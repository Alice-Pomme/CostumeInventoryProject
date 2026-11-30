import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export const COSTUME_SELECT_FULL =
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
    lower.includes("tailles")
  );
}

type CostumeWrite = {
  nom: string;
  theme: string | null;
  description: string | null;
  nombre: number;
  tranche_age: string | null;
  tailles: string[];
  photo_url?: string | null;
};

/**
 * List costumes; if size columns are missing, fall back to base select
 * so the UI still loads before costume-sizes.sql is applied.
 */
export async function listCostumesRows(supabase: SupabaseClient) {
  const full = await supabase
    .from("costumes")
    .select(COSTUME_SELECT_FULL)
    .order("nom");

  if (!full.error) {
    return {
      data: full.data,
      error: null as null,
      sizeColumnsReady: true,
    };
  }

  if (!isMissingColumnError(full.error.message)) {
    return {
      data: null,
      error: full.error,
      sizeColumnsReady: false,
    };
  }

  const base = await supabase
    .from("costumes")
    .select(COSTUME_SELECT_BASE)
    .order("nom");

  return {
    data: base.data,
    error: base.error,
    sizeColumnsReady: false,
  };
}

/**
 * Insert costume with size fields; on missing-column error, retry without them.
 */
export async function insertCostumeRow(
  supabase: SupabaseClient,
  row: CostumeWrite,
) {
  const withSizes = await supabase
    .from("costumes")
    .insert({
      nom: row.nom,
      theme: row.theme,
      description: row.description,
      nombre: row.nombre,
      tranche_age: row.tranche_age,
      tailles: row.tailles,
      photo_url: row.photo_url ?? null,
    })
    .select(COSTUME_SELECT_FULL)
    .single();

  if (!withSizes.error && withSizes.data) {
    return {
      data: withSizes.data,
      error: null as null,
      sizeColumnsReady: true,
      sizeFieldsSkipped: false,
    };
  }

  if (!isMissingColumnError(withSizes.error?.message)) {
    return {
      data: null,
      error: withSizes.error,
      sizeColumnsReady: false,
      sizeFieldsSkipped: false,
    };
  }

  const base = await supabase
    .from("costumes")
    .insert({
      nom: row.nom,
      theme: row.theme,
      description: row.description,
      nombre: row.nombre,
      photo_url: row.photo_url ?? null,
    })
    .select(COSTUME_SELECT_BASE)
    .single();

  return {
    data: base.data,
    error: base.error,
    sizeColumnsReady: false,
    sizeFieldsSkipped: true,
  };
}

/**
 * Update costume with size fields; retry without them if columns missing.
 */
export async function updateCostumeRow(
  supabase: SupabaseClient,
  id: string,
  row: CostumeWrite & { photo_url?: string },
) {
  const withSizes: Record<string, unknown> = {
    nom: row.nom,
    theme: row.theme,
    description: row.description,
    nombre: row.nombre,
    tranche_age: row.tranche_age,
    tailles: row.tailles,
  };
  if (row.photo_url !== undefined) withSizes.photo_url = row.photo_url;

  const first = await supabase.from("costumes").update(withSizes).eq("id", id);
  if (!first.error) {
    return { error: null as null, sizeFieldsSkipped: false };
  }

  if (!isMissingColumnError(first.error.message)) {
    return { error: first.error, sizeFieldsSkipped: false };
  }

  const base: Record<string, unknown> = {
    nom: row.nom,
    theme: row.theme,
    description: row.description,
    nombre: row.nombre,
  };
  if (row.photo_url !== undefined) base.photo_url = row.photo_url;

  const second = await supabase.from("costumes").update(base).eq("id", id);
  return {
    error: second.error,
    sizeFieldsSkipped: true,
  };
}
