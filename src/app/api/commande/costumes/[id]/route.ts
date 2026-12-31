import { NextResponse } from "next/server";
import {
  reservedByCostumeForDates,
  stockFromTotals,
} from "@/lib/costume-availability";
import {
  COSTUME_SELECT_BASE,
  COSTUME_SELECT_FULL,
  COSTUME_SELECT_FULL_NO_CAT,
  COSTUME_SELECT_PRIX,
  COSTUME_SELECT_PRIX_NO_CAT,
  COSTUME_SELECT_LIVE,
  COSTUME_SELECT_SIZES,
  isMissingColumnError,
} from "@/lib/costume-columns";
import { photoUrlsFromRow, coverFromPhotos } from "@/lib/costume-photos";
import {
  prixFromRow,
  taillesFromRow,
  tranchesAgeFromRow,
} from "@/lib/costume-size";
import { isIsoDate } from "@/lib/rental-dates";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

type Ctx = { params: Promise<{ id: string }> };

async function loadCostume(
  supabase: ReturnType<typeof createServiceClient>,
  id: string,
) {
  for (const select of [
    COSTUME_SELECT_FULL,
    COSTUME_SELECT_FULL_NO_CAT,
    COSTUME_SELECT_PRIX,
    COSTUME_SELECT_PRIX_NO_CAT,
  COSTUME_SELECT_LIVE,
  COSTUME_SELECT_SIZES,
  COSTUME_SELECT_BASE,
  ]) {
    const res = await supabase
      .from("costumes")
      .select(select)
      .eq("id", id)
      .maybeSingle();
    if (!res.error && res.data) {
      return { data: res.data as unknown as Record<string, unknown>, error: null };
    }
    if (res.error && !isMissingColumnError(res.error.message)) {
      return { data: null, error: res.error };
    }
  }
  return { data: null, error: null };
}

type LinkRow = {
  id: string;
  quantite_par_costume: number | null;
  ordre_habillage: number | null;
  notes: string | null;
  pieces:
    | {
        id: string;
        nom: string;
        categorie: string | null;
        photo_url: string | null;
        notes: string | null;
        stock_total?: number | null;
      }
    | {
        id: string;
        nom: string;
        categorie: string | null;
        photo_url: string | null;
        notes: string | null;
        stock_total?: number | null;
      }[]
    | null;
};

function publicPiece(link: LinkRow) {
  const raw = Array.isArray(link.pieces) ? link.pieces[0] : link.pieces;
  return {
    id: link.id,
    quantite_par_costume: link.quantite_par_costume,
    ordre_habillage: link.ordre_habillage,
    notes: link.notes,
    pieces: raw
      ? {
          id: raw.id,
          nom: raw.nom,
          categorie: raw.categorie,
          photo_url: raw.photo_url,
          notes: raw.notes,
        }
      : null,
  };
}

export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const url = new URL(request.url);
  const debut = String(url.searchParams.get("debut") ?? "").trim();
  const fin = String(url.searchParams.get("fin") ?? "").trim();
  if (!isIsoDate(debut) || !isIsoDate(fin) || fin < debut) {
    return NextResponse.json(
      { ok: false, message: "Période de location requise." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!hasSupabaseEnv()) {
    const { SAMPLE_COSTUMES, SAMPLE_PIECES } = await import(
      "@/lib/commande-sample"
    );
    const costume = SAMPLE_COSTUMES.find((c) => c.id === id) ?? SAMPLE_COSTUMES[0];
    return NextResponse.json(
      {
        ok: true,
        debut,
        fin,
        sample: true,
        costume: { ...costume },
        pieces: SAMPLE_PIECES.map((p) => ({ ...p })),
        warnings: [
          "Données d’exemple — liez les secrets Supabase pour l’inventaire réel.",
        ],
      },
      { headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    const { data: row, error } = await loadCostume(supabase, id);
    if (error) {
      const code = classifySupabaseError(error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }
    if (!row) {
      return NextResponse.json(
        { ok: false, message: "Costume introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

    const { data: links, error: linksError } = await supabase
      .from("costume_pieces")
      .select(
        "id, quantite_par_costume, ordre_habillage, notes, pieces(id, nom, categorie, photo_url, notes)",
      )
      .eq("costume_id", id)
      .order("ordre_habillage", { ascending: true });

    if (linksError) {
      const code = classifySupabaseError(linksError.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const { reserved, lignesReady } = await reservedByCostumeForDates(
      supabase,
      debut,
      fin,
    );
    const total =
      typeof row.nombre === "number"
        ? row.nombre
        : Number(row.nombre ?? 1) || 1;
    const stock = stockFromTotals(id, total, reserved);
    const urls = photoUrlsFromRow(row);
    const coverRaw = typeof row.photo_url === "string" ? row.photo_url : null;

    return NextResponse.json(
      {
        ok: true,
        debut,
        fin,
        costume: {
          id,
          nom: String(row.nom ?? ""),
          theme:
            typeof row.theme === "string"
              ? row.theme
              : row.theme == null
                ? null
                : String(row.theme),
          categorie:
            typeof row.categorie === "string"
              ? row.categorie
              : row.categorie == null
                ? null
                : String(row.categorie),
          description:
            typeof row.description === "string"
              ? row.description
              : row.description == null
                ? null
                : String(row.description),
          photo_url: coverFromPhotos(urls, coverRaw),
          photo_urls: urls,
          tranche_age:
            typeof row.tranche_age === "string" ? row.tranche_age : null,
          tranches_age: tranchesAgeFromRow(row),
          tailles: taillesFromRow(row.tailles),
          prix_location: prixFromRow(row.prix_location),
          total: stock.total,
          disponible: stock.disponible,
        },
        pieces: ((links ?? []) as unknown as LinkRow[]).map(publicPiece),
        warnings: [],
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erreur de disponibilité.";
    const code = classifySupabaseError(message);
    return NextResponse.json(
      { ok: false, message: messageForFailCode(code) },
      { status: 502, headers: NO_STORE },
    );
  }
}
