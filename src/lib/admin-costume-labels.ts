import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingColumnError } from "@/lib/costume-columns";
import { coverFromPhotos, photoUrlsFromRow } from "@/lib/costume-photos";
import { prixFromRow } from "@/lib/costume-size";

export type CostumeLabel = {
  id: string;
  nom: string;
  photo_url: string | null;
  prix_location: number;
};

const SELECT_ATTEMPTS = [
  "id, nom, photo_url, photo_urls, prix_location",
  "id, nom, photo_url, prix_location",
  "id, nom, photo_url",
  "id, nom",
];

/**
 * Load costume display fields with graceful column fallbacks.
 * Never silently drop rows when optional columns (prix / photo_urls) are missing.
 */
export async function loadCostumeLabels(
  supabase: SupabaseClient,
  costumeIds: string[],
): Promise<Map<string, CostumeLabel>> {
  const ids = [...new Set(costumeIds.map((id) => String(id ?? "").trim()).filter(Boolean))];
  const out = new Map<string, CostumeLabel>();
  if (!ids.length) return out;

  let lastError: { message: string } | null = null;
  for (const select of SELECT_ATTEMPTS) {
    const res = await supabase.from("costumes").select(select).in("id", ids);
    if (!res.error) {
      for (const row of (res.data ?? []) as unknown as Record<string, unknown>[]) {
        const id = String(row.id ?? "").trim();
        if (!id) continue;
        const nomRaw = typeof row.nom === "string" ? row.nom.trim() : "";
        const urls = photoUrlsFromRow(row);
        const coverRaw =
          typeof row.photo_url === "string" ? row.photo_url.trim() : null;
        out.set(id, {
          id,
          nom: nomRaw || "Costume",
          photo_url: coverFromPhotos(urls, coverRaw),
          prix_location: prixFromRow(row.prix_location),
        });
      }
      return out;
    }
    lastError = res.error;
    if (!isMissingColumnError(res.error.message)) {
      break;
    }
  }

  if (lastError) {
    console.error("loadCostumeLabels failed:", lastError.message);
  }
  return out;
}
