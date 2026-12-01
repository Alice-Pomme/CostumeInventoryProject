import { NextResponse } from "next/server";
import { requireViewerOrResponse } from "@/lib/auth/require-viewer";
import {
  reservedByCostumeForDates,
  stockFromTotals,
} from "@/lib/costume-availability";
import { listCostumesRows } from "@/lib/costume-columns";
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

export async function GET(request: Request) {
  const identity = await requireViewerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion Cursor requise." },
      { status: 401, headers: NO_STORE },
    );
  }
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
    const { SAMPLE_COSTUMES } = await import("@/lib/commande-sample");
    return NextResponse.json(
      {
        ok: true,
        debut,
        fin,
        sample: true,
        costumes: SAMPLE_COSTUMES.map((c) => ({ ...c })),
        warnings: [
          "Données d’exemple — liez les secrets Supabase pour l’inventaire réel.",
        ],
      },
      { headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    const listed = await listCostumesRows(supabase);
    if (listed.error) {
      const code = classifySupabaseError(listed.error.message);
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

    const costumes = (listed.data ?? [])
      .map((row) => {
        const id = String(row.id ?? "");
        const nom = String(row.nom ?? "").trim();
        if (!id || !nom) return null;
        const total =
          typeof row.nombre === "number"
            ? row.nombre
            : Number(row.nombre ?? 1) || 1;
        const stock = stockFromTotals(id, total, reserved);
        const urls = photoUrlsFromRow(row);
        const coverRaw =
          typeof row.photo_url === "string" ? row.photo_url : null;
        return {
          id,
          nom,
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
          photo_url: coverFromPhotos(urls, coverRaw),
          description:
            typeof row.description === "string"
              ? row.description
              : row.description == null
                ? null
                : String(row.description),
          tranche_age:
            typeof row.tranche_age === "string" ? row.tranche_age : null,
          tranches_age: tranchesAgeFromRow(row),
          tailles: taillesFromRow(row.tailles),
          prix_location: prixFromRow(row.prix_location),
          total: stock.total,
          disponible: stock.disponible,
          reserved: stock.reserved,
        };
      })
      .filter(Boolean);

    return NextResponse.json(
      {
        ok: true,
        debut,
        fin,
        costumes,
        warnings: lignesReady
          ? []
          : [
              "Table commande_lignes absente — disponibilité basée sur commandes.costume_id. Exécutez docs/sql/commande-lignes.sql.",
            ],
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
