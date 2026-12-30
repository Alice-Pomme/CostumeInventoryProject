import { NextResponse } from "next/server";
import { requireManagerOrResponse } from "@/lib/auth/manager";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { getSupabaseUrl, hasSupabaseEnv } from "@/lib/supabase/env";
import {
  insertCostumeRow,
  listCostumesRows,
  updateCostumeRow,
} from "@/lib/costume-columns";
import {
  coverFromPhotos,
  photoUrlsFromRow,
  resolveCostumePhotosFromForm,
} from "@/lib/costume-photos";
import {
  parsePrixLocation,
  parseTailles,
  parseTranchesAge,
  prixFromRow,
  taillesFromRow,
  tranchesAgeFromRow,
} from "@/lib/costume-size";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

type CostumeDto = {
  id: string;
  nom: string;
  theme: string | null;
  categorie: string | null;
  photo_url: string | null;
  photo_urls: string[];
  description: string | null;
  nombre: number;
  tranche_age: string | null;
  tranches_age: string[];
  tailles: string[];
  prix_location: number;
};

function hostLabel(): string | null {
  const url = getSupabaseUrl();
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

function emptyToNull(value: FormDataEntryValue | null): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

function toCostume(row: Record<string, unknown>): CostumeDto | null {
  const id = row.id == null ? "" : String(row.id);
  const nom = row.nom == null ? "" : String(row.nom);
  if (!id || !nom.trim()) return null;
  const nombreRaw = row.nombre;
  const ages = tranchesAgeFromRow(row);
  const urls = photoUrlsFromRow(row);
  const coverRaw =
    typeof row.photo_url === "string"
      ? row.photo_url
      : row.photo_url == null
        ? null
        : String(row.photo_url);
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
    photo_urls: urls,
    description:
      typeof row.description === "string"
        ? row.description
        : row.description == null
          ? null
          : String(row.description),
    nombre:
      typeof nombreRaw === "number"
        ? nombreRaw
        : nombreRaw == null
          ? 1
          : Number(nombreRaw) || 1,
    tranche_age: ages[0] ?? null,
    tranches_age: ages,
    tailles: taillesFromRow(row.tailles),
    prix_location: prixFromRow(row.prix_location),
  };
}

export async function GET(request: Request) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      {
        ok: false,
        costumes: [] as CostumeDto[],
        message: "Connexion gestionnaire requise. Rouvrez l’app depuis Cursor.",
      },
      { status: 401, headers: NO_STORE },
    );
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      {
        ok: false,
        costumes: [] as CostumeDto[],
        message: messageForFailCode("not_configured"),
        host: hostLabel(),
      },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    const {
      data,
      error,
      sizeColumnsReady,
      photoUrlsReady,
      prixReady,
      multiAgeReady,
      categorieReady,
    } = await listCostumesRows(supabase);

    if (error) {
      const code = classifySupabaseError(error.message);
      return NextResponse.json(
        {
          ok: false,
          costumes: [] as CostumeDto[],
          message: messageForFailCode(code),
          host: hostLabel(),
        },
        { status: 502, headers: NO_STORE },
      );
    }

    const costumes = (data ?? [])
      .map((row) => toCostume(row as Record<string, unknown>))
      .filter((c): c is CostumeDto => c != null);

    const warnings: string[] = [];
    if (!sizeColumnsReady) {
      warnings.push(
        "Colonnes tranche_age / tailles absentes — exécutez docs/sql/costume-sizes.sql.",
      );
    }
    if (!photoUrlsReady) {
      warnings.push(
        "Colonne photo_urls absente — une seule photo (couverture) est utilisée. Exécutez docs/sql/costume-photos.sql.",
      );
    }
    if (!prixReady || !multiAgeReady) {
      warnings.push(
        "Colonnes prix / tranches d’âge multiples absentes — exécutez docs/sql/costume-prix-ages.sql.",
      );
    }
    if (!categorieReady) {
      warnings.push(
        "Colonne categorie absente — regroupement limité. Exécutez docs/sql/costume-categorie.sql.",
      );
    }

    return NextResponse.json(
      {
        ok: true,
        costumes,
        message: null,
        host: hostLabel(),
        warning: warnings.length ? warnings.join(" ") : null,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("GET /api/costumes threw:", err);
    return NextResponse.json(
      {
        ok: false,
        costumes: [] as CostumeDto[],
        message: messageForFailCode("unexpected"),
      },
      { status: 500, headers: NO_STORE },
    );
  }
}

/** Create costume (+ optional photo + optional piece_ids[]). */
export async function POST(request: Request) {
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
    const nombre = Math.max(1, Number(formData.get("nombre") || 1) || 1);
    const tranches_age = parseTranchesAge(formData);
    const tranche_age = tranches_age[0] ?? null;
    const tailles = parseTailles(formData);
    const prix_location = parsePrixLocation(formData.get("prix_location"));
    const { data, error, sizeFieldsSkipped, photoUrlsSkipped } =
      await insertCostumeRow(supabase, {
        nom,
        theme: emptyToNull(formData.get("theme")),
        categorie: emptyToNull(formData.get("categorie")),
        description: emptyToNull(formData.get("description")),
        nombre,
        tranche_age,
        tranches_age,
        tailles,
        prix_location,
        photo_url: null,
        photo_urls: [],
      });

    if (error || !data) {
      const code = classifySupabaseError(error?.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const costumeId = String(data.id);
    let photoWarning: string | null = null;
    try {
      const photos = await resolveCostumePhotosFromForm(formData, costumeId);
      if (photos.photo_urls.length) {
        const photoUpdate = await updateCostumeRow(supabase, costumeId, {
          nom,
          theme: emptyToNull(formData.get("theme")),
          categorie: emptyToNull(formData.get("categorie")),
          description: emptyToNull(formData.get("description")),
          nombre,
          tranche_age,
          tranches_age,
          tailles,
          prix_location,
          photo_url: photos.photo_url,
          photo_urls: photos.photo_urls,
        });
        if (!photoUpdate.error) {
          (data as { photo_url: string | null }).photo_url = photos.photo_url;
          (data as { photo_urls?: string[] }).photo_urls = photos.photo_urls;
        }
        if (photoUpdate.photoUrlsSkipped) {
          photoWarning =
            "Photos enregistrées en couverture seule — exécutez docs/sql/costume-photos.sql.";
        }
      }
    } catch (err) {
      return NextResponse.json(
        {
          ok: true,
          costume: toCostume(data as Record<string, unknown>),
          warning:
            err instanceof Error
              ? err.message
              : "Costume créé, mais les photos ont échoué.",
        },
        { status: 201, headers: NO_STORE },
      );
    }

    const pieceIds = formData
      .getAll("piece_ids")
      .map((v) => String(v).trim())
      .filter(Boolean);

    if (pieceIds.length) {
      const rows = pieceIds.map((piece_id, index) => ({
        costume_id: costumeId,
        piece_id,
        quantite_par_costume: 1,
        ordre_habillage: index + 1,
      }));
      const { error: linkError } = await supabase
        .from("costume_pieces")
        .insert(rows);
      if (linkError) {
        return NextResponse.json(
          {
            ok: true,
            costume: toCostume(data as Record<string, unknown>),
            warning:
              "Costume créé, mais certaines pièces n’ont pas pu être liées.",
          },
          { status: 201, headers: NO_STORE },
        );
      }
    }

    const warnings: string[] = [];
    if (sizeFieldsSkipped) {
      warnings.push(
        "Costume créé sans tranche d’âge / tailles — exécutez docs/sql/costume-sizes.sql.",
      );
    }
    if (photoUrlsSkipped || photoWarning) {
      warnings.push(
        photoWarning ||
          "Multi-photos limitées — exécutez docs/sql/costume-photos.sql.",
      );
    }

    return NextResponse.json(
      {
        ok: true,
        costume: toCostume(data as Record<string, unknown>),
        host: hostLabel(),
        warning: warnings.length ? warnings.join(" ") : null,
      },
      { status: 201, headers: NO_STORE },
    );
  } catch (err) {
    console.error("POST /api/costumes threw:", err);
    return NextResponse.json(
      { ok: false, message: messageForFailCode("unexpected") },
      { status: 500, headers: NO_STORE },
    );
  }
}
