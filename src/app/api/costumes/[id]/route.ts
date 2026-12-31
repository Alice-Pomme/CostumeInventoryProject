import { NextResponse } from "next/server";
import { requireManagerOrResponse } from "@/lib/auth/manager";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { updateCostumeRow } from "@/lib/costume-columns";
import { resolveCostumePhotosFromForm } from "@/lib/costume-photos";
import {
  parseTailles,
  parsePrixLocation,
  parseTranchesAge,
} from "@/lib/costume-size";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

function emptyToNull(value: FormDataEntryValue | null): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { ok: false, message: messageForFailCode("not_configured") },
      { status: 503, headers: NO_STORE },
    );
  }

  const { id } = await context.params;
  try {
    const supabase = createServiceClient();
    const [costumeRes, linksRes, piecesRes] = await Promise.all([
      supabase.from("costumes").select("*").eq("id", id).maybeSingle(),
      supabase
        .from("costume_pieces")
        .select(
          "id, costume_id, piece_id, quantite_par_costume, ordre_habillage, notes, created_at, pieces(id, nom, categorie, photo_url, stock_total)",
        )
        .eq("costume_id", id)
        .order("ordre_habillage", { ascending: true }),
      supabase.from("pieces").select("id, nom, categorie").order("nom"),
    ]);

    if (costumeRes.error) {
      const code = classifySupabaseError(costumeRes.error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }
    if (!costumeRes.data) {
      return NextResponse.json(
        { ok: false, message: "Costume introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        costume: costumeRes.data,
        links: linksRes.data ?? [],
        pieces: piecesRes.data ?? [],
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("GET /api/costumes/[id] threw:", err);
    return NextResponse.json(
      { ok: false, message: messageForFailCode("unexpected") },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function PATCH(request: Request, context: Ctx) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { ok: false, message: messageForFailCode("not_configured") },
      { status: 503, headers: NO_STORE },
    );
  }

  const { id } = await context.params;
  try {
    const formData = await request.formData();
    const nom = String(formData.get("nom") ?? "").trim();
    if (!nom) {
      return NextResponse.json(
        { ok: false, message: "Le nom est obligatoire." },
        { status: 400, headers: NO_STORE },
      );
    }

    const supabase = createServiceClient();
    let photo_url: string | null | undefined;
    let photo_urls: string[] | undefined;
    try {
      const photos = await resolveCostumePhotosFromForm(formData, id);
      photo_url = photos.photo_url;
      photo_urls = photos.photo_urls;
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          message:
            err instanceof Error ? err.message : "Échec du téléversement photo.",
        },
        { status: 400, headers: NO_STORE },
      );
    }

    const tranches_age = parseTranchesAge(formData);
    const updates = {
      nom,
      theme: emptyToNull(formData.get("theme")),
      categorie: emptyToNull(formData.get("categorie")),
      description: emptyToNull(formData.get("description")),
      nombre: Math.max(1, Number(formData.get("nombre") || 1) || 1),
      tranche_age: tranches_age[0] ?? null,
      tranches_age,
      tailles: parseTailles(formData),
      prix_location: parsePrixLocation(formData.get("prix_location")),
      photo_url,
      photo_urls,
    };

    const {
      error,
      sizeFieldsSkipped,
      photoUrlsSkipped,
      prixSkipped,
      multiAgeSkipped,
      categorieSkipped,
    } = await updateCostumeRow(supabase, id, updates);

    if (error) {
      const code = classifySupabaseError(error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const warnings: string[] = [];
    if (sizeFieldsSkipped) {
      warnings.push(
        "Enregistré sans tranche d’âge / tailles — exécutez docs/sql/costume-sizes.sql.",
      );
    }
    if (photoUrlsSkipped) {
      warnings.push(
        "Multi-photos limitées à la couverture — exécutez docs/sql/costume-photos.sql.",
      );
    }
    if (prixSkipped || multiAgeSkipped) {
      warnings.push(
        "Prix / âges multiples non enregistrés — exécutez docs/sql/costume-prix-ages.sql.",
      );
    }
    if (categorieSkipped) {
      warnings.push(
        "Catégorie non enregistrée — exécutez docs/sql/costume-categorie.sql.",
      );
    }

    return NextResponse.json(
      {
        ok: true,
        warning: warnings.length ? warnings.join(" ") : null,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("PATCH /api/costumes/[id] threw:", err);
    return NextResponse.json(
      { ok: false, message: messageForFailCode("unexpected") },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function DELETE(request: Request, context: Ctx) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { ok: false, message: messageForFailCode("not_configured") },
      { status: 503, headers: NO_STORE },
    );
  }

  const { id } = await context.params;
  try {
    const supabase = createServiceClient();
    const { error } = await supabase.from("costumes").delete().eq("id", id);
    if (error) {
      const code = classifySupabaseError(error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }
    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    console.error("DELETE /api/costumes/[id] threw:", err);
    return NextResponse.json(
      { ok: false, message: messageForFailCode("unexpected") },
      { status: 500, headers: NO_STORE },
    );
  }
}
