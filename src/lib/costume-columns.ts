import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export const COSTUME_SELECT_FULL =
  "id, nom, theme, photo_url, photo_urls, description, nombre, tranche_age, tailles";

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
    lower.includes("tailles") ||
    lower.includes("photo_urls")
  );
}

export type CostumeWrite = {
  nom: string;
  theme: string | null;
  description: string | null;
  nombre: number;
  tranche_age: string | null;
  tailles: string[];
  photo_url?: string | null;
  photo_urls?: string[] | null;
};

type ListResult = {
  data: Record<string, unknown>[] | null;
  error: { message: string } | null;
  sizeColumnsReady: boolean;
  photoUrlsReady: boolean;
};

/**
 * List costumes with graceful column fallbacks
 * (photo_urls → sizes → base).
 */
export async function listCostumesRows(
  supabase: SupabaseClient,
): Promise<ListResult> {
  const full = await supabase
    .from("costumes")
    .select(COSTUME_SELECT_FULL)
    .order("nom");

  if (!full.error) {
    return {
      data: (full.data ?? []) as Record<string, unknown>[],
      error: null,
      sizeColumnsReady: true,
      photoUrlsReady: true,
    };
  }

  if (!isMissingColumnError(full.error.message)) {
    return {
      data: null,
      error: full.error,
      sizeColumnsReady: false,
      photoUrlsReady: false,
    };
  }

  const sizes = await supabase
    .from("costumes")
    .select(COSTUME_SELECT_SIZES)
    .order("nom");

  if (!sizes.error) {
    return {
      data: (sizes.data ?? []) as Record<string, unknown>[],
      error: null,
      sizeColumnsReady: true,
      photoUrlsReady: false,
    };
  }

  if (!isMissingColumnError(sizes.error.message)) {
    return {
      data: null,
      error: sizes.error,
      sizeColumnsReady: false,
      photoUrlsReady: false,
    };
  }

  const base = await supabase
    .from("costumes")
    .select(COSTUME_SELECT_BASE)
    .order("nom");

  return {
    data: (base.data ?? null) as Record<string, unknown>[] | null,
    error: base.error,
    sizeColumnsReady: false,
    photoUrlsReady: false,
  };
}

function stripOptionalColumns(
  row: CostumeWrite,
  opts: { sizes: boolean; photoUrls: boolean },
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
  if (opts.photoUrls && row.photo_urls !== undefined) {
    out.photo_urls = row.photo_urls ?? [];
  }
  return out;
}

/**
 * Insert costume; retry without optional columns if missing.
 */
export async function insertCostumeRow(
  supabase: SupabaseClient,
  row: CostumeWrite,
) {
  const attempts: Array<{
    sizes: boolean;
    photoUrls: boolean;
    select: string;
  }> = [
    { sizes: true, photoUrls: true, select: COSTUME_SELECT_FULL },
    { sizes: true, photoUrls: false, select: COSTUME_SELECT_SIZES },
    { sizes: false, photoUrls: false, select: COSTUME_SELECT_BASE },
  ];

  let lastError: { message: string } | null = null;
  for (const attempt of attempts) {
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
        sizeFieldsSkipped: !attempt.sizes,
        photoUrlsSkipped: !attempt.photoUrls && row.photo_urls != null,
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
    sizeFieldsSkipped: false,
    photoUrlsSkipped: false,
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
  const attempts: Array<{ sizes: boolean; photoUrls: boolean }> = [
    { sizes: true, photoUrls: true },
    { sizes: true, photoUrls: false },
    { sizes: false, photoUrls: false },
  ];

  let lastError: { message: string } | null = null;
  for (const attempt of attempts) {
    const payload = stripOptionalColumns(row, attempt);
    const res = await supabase.from("costumes").update(payload).eq("id", id);
    if (!res.error) {
      return {
        error: null as null,
        sizeFieldsSkipped: !attempt.sizes,
        photoUrlsSkipped: !attempt.photoUrls && row.photo_urls != null,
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
  };
}
