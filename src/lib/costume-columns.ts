import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export const COSTUME_SELECT_FULL =
  "id, nom, theme, photo_url, photo_urls, description, nombre, tranche_age, tranches_age, tailles, prix_location";

export const COSTUME_SELECT_PRIX =
  "id, nom, theme, photo_url, description, nombre, tranche_age, tranches_age, tailles, prix_location";

export const COSTUME_SELECT_SIZES =
  "id, nom, theme, photo_url, description, nombre, tranche_age, tailles";

export const COSTUME_SELECT_BASE =
  "id, nom, theme, photo_url, description, nombre";

/** True when PostgREST/Postgres complains about unknown columns. */
export function isMissingColumnError(
  message: string | null | undefined,
): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("does not exist") ||
    lower.includes("could not find the") ||
    (lower.includes("column") && lower.includes("schema cache")) ||
    lower.includes("tranche_age") ||
    lower.includes("tranches_age") ||
    lower.includes("tailles") ||
    lower.includes("photo_urls") ||
    lower.includes("prix_location")
  );
}

export type CostumeWrite = {
  nom: string;
  theme: string | null;
  description: string | null;
  nombre: number;
  tranche_age: string | null;
  tranches_age?: string[];
  tailles: string[];
  prix_location?: number;
  photo_url?: string | null;
  photo_urls?: string[] | null;
};

type ListResult = {
  data: Record<string, unknown>[] | null;
  error: { message: string } | null;
  sizeColumnsReady: boolean;
  photoUrlsReady: boolean;
  prixReady: boolean;
  multiAgeReady: boolean;
};

type WriteOpts = {
  sizes: boolean;
  photoUrls: boolean;
  prix: boolean;
  multiAge: boolean;
};

/**
 * List costumes with graceful column fallbacks.
 */
export async function listCostumesRows(
  supabase: SupabaseClient,
): Promise<ListResult> {
  const attempts: Array<{
    select: string;
    sizeColumnsReady: boolean;
    photoUrlsReady: boolean;
    prixReady: boolean;
    multiAgeReady: boolean;
  }> = [
    {
      select: COSTUME_SELECT_FULL,
      sizeColumnsReady: true,
      photoUrlsReady: true,
      prixReady: true,
      multiAgeReady: true,
    },
    {
      select: COSTUME_SELECT_PRIX,
      sizeColumnsReady: true,
      photoUrlsReady: false,
      prixReady: true,
      multiAgeReady: true,
    },
    {
      select: COSTUME_SELECT_SIZES,
      sizeColumnsReady: true,
      photoUrlsReady: false,
      prixReady: false,
      multiAgeReady: false,
    },
    {
      select: COSTUME_SELECT_BASE,
      sizeColumnsReady: false,
      photoUrlsReady: false,
      prixReady: false,
      multiAgeReady: false,
    },
  ];

  let lastError: { message: string } | null = null;
  for (const attempt of attempts) {
    const res = await supabase
      .from("costumes")
      .select(attempt.select)
      .order("nom");
    if (!res.error) {
      return {
        data: (res.data ?? []) as unknown as Record<string, unknown>[],
        error: null,
        sizeColumnsReady: attempt.sizeColumnsReady,
        photoUrlsReady: attempt.photoUrlsReady,
        prixReady: attempt.prixReady,
        multiAgeReady: attempt.multiAgeReady,
      };
    }
    lastError = res.error;
    if (!isMissingColumnError(res.error.message)) {
      return {
        data: null,
        error: res.error,
        sizeColumnsReady: false,
        photoUrlsReady: false,
        prixReady: false,
        multiAgeReady: false,
      };
    }
  }

  return {
    data: null,
    error: lastError,
    sizeColumnsReady: false,
    photoUrlsReady: false,
    prixReady: false,
    multiAgeReady: false,
  };
}

function stripOptionalColumns(
  row: CostumeWrite,
  opts: WriteOpts,
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    nom: row.nom,
    theme: row.theme,
    description: row.description,
    nombre: row.nombre,
  };
  if (row.photo_url !== undefined) out.photo_url = row.photo_url;
  if (opts.sizes) {
    out.tranche_age = row.tranche_age;
    out.tailles = row.tailles;
  }
  if (opts.multiAge && row.tranches_age !== undefined) {
    out.tranches_age = row.tranches_age ?? [];
  }
  if (opts.prix && row.prix_location !== undefined) {
    out.prix_location = row.prix_location;
  }
  if (opts.photoUrls && row.photo_urls !== undefined) {
    out.photo_urls = row.photo_urls ?? [];
  }
  return out;
}

const WRITE_ATTEMPTS: Array<WriteOpts & { select: string }> = [
  {
    sizes: true,
    photoUrls: true,
    prix: true,
    multiAge: true,
    select: COSTUME_SELECT_FULL,
  },
  {
    sizes: true,
    photoUrls: false,
    prix: true,
    multiAge: true,
    select: COSTUME_SELECT_PRIX,
  },
  {
    sizes: true,
    photoUrls: false,
    prix: false,
    multiAge: false,
    select: COSTUME_SELECT_SIZES,
  },
  {
    sizes: false,
    photoUrls: false,
    prix: false,
    multiAge: false,
    select: COSTUME_SELECT_BASE,
  },
];

/**
 * Insert costume; retry without optional columns if missing.
 */
export async function insertCostumeRow(
  supabase: SupabaseClient,
  row: CostumeWrite,
) {
  let lastError: { message: string } | null = null;
  for (const attempt of WRITE_ATTEMPTS) {
    const payload = stripOptionalColumns(row, attempt);
    const res = await supabase
      .from("costumes")
      .insert(payload)
      .select(attempt.select)
      .single();

    if (!res.error && res.data) {
      return {
        data: res.data as unknown as Record<string, unknown>,
        error: null as null,
        sizeColumnsReady: attempt.sizes,
        photoUrlsReady: attempt.photoUrls,
        prixReady: attempt.prix,
        multiAgeReady: attempt.multiAge,
        sizeFieldsSkipped: !attempt.sizes,
        photoUrlsSkipped: !attempt.photoUrls && row.photo_urls != null,
        prixSkipped: !attempt.prix && row.prix_location != null,
        multiAgeSkipped: !attempt.multiAge && (row.tranches_age?.length ?? 0) > 0,
      };
    }

    lastError = res.error;
    if (!isMissingColumnError(res.error?.message)) {
      break;
    }
  }

  return {
    data: null,
    error: lastError,
    sizeColumnsReady: false,
    photoUrlsReady: false,
    prixReady: false,
    multiAgeReady: false,
    sizeFieldsSkipped: false,
    photoUrlsSkipped: false,
    prixSkipped: false,
    multiAgeSkipped: false,
  };
}

/**
 * Update costume; retry without optional columns if missing.
 */
export async function updateCostumeRow(
  supabase: SupabaseClient,
  id: string,
  row: CostumeWrite,
) {
  let lastError: { message: string } | null = null;
  for (const attempt of WRITE_ATTEMPTS) {
    const payload = stripOptionalColumns(row, attempt);
    const res = await supabase.from("costumes").update(payload).eq("id", id);
    if (!res.error) {
      return {
        error: null as null,
        sizeFieldsSkipped: !attempt.sizes,
        photoUrlsSkipped: !attempt.photoUrls && row.photo_urls != null,
        prixSkipped: !attempt.prix && row.prix_location != null,
        multiAgeSkipped:
          !attempt.multiAge && (row.tranches_age?.length ?? 0) > 0,
      };
    }
    lastError = res.error;
    if (!isMissingColumnError(res.error.message)) {
      break;
    }
  }

  return {
    error: lastError,
    sizeFieldsSkipped: false,
    photoUrlsSkipped: false,
    prixSkipped: false,
    multiAgeSkipped: false,
  };
}
