import "server-only";

import { storeInventoryPhoto } from "@/lib/supabase/store-photo";

export const MAX_COSTUME_PHOTOS = 8;

/** Normalize photo_urls array from a DB row; fall back to photo_url. */
export function photoUrlsFromRow(row: Record<string, unknown>): string[] {
  const fromArray = Array.isArray(row.photo_urls)
    ? row.photo_urls.map((u) => String(u ?? "").trim()).filter(Boolean)
    : [];
  if (fromArray.length) return fromArray;
  const single =
    typeof row.photo_url === "string" ? row.photo_url.trim() : "";
  return single ? [single] : [];
}

export function coverFromPhotos(
  urls: string[],
  preferred: string | null | undefined,
): string | null {
  if (preferred && urls.includes(preferred)) return preferred;
  return urls[0] ?? null;
}

/**
 * Merge kept existing URLs + newly uploaded files; resolve cover.
 * Form: photo_keep[], photos (File[]), photo_cover (url or __pending:N).
 */
export async function resolveCostumePhotosFromForm(
  formData: FormData,
  costumeId: string,
): Promise<{ photo_urls: string[]; photo_url: string | null }> {
  const keep = formData
    .getAll("photo_keep")
    .map((v) => String(v).trim())
    .filter(Boolean);

  const files = formData
    .getAll("photos")
    .filter((v): v is File => v instanceof File && v.size > 0);

  // Also accept legacy single "photo" field
  const single = formData.get("photo");
  if (single instanceof File && single.size > 0) {
    files.push(single);
  }

  const remainingSlots = Math.max(0, MAX_COSTUME_PHOTOS - keep.length);
  const toUpload = files.slice(0, remainingSlots);

  const uploaded: string[] = [];
  for (const file of toUpload) {
    uploaded.push(await storeInventoryPhoto(`costumes/${costumeId}`, file));
  }

  const photo_urls = [...keep, ...uploaded].slice(0, MAX_COSTUME_PHOTOS);
  const coverRaw = String(formData.get("photo_cover") ?? "").trim();

  let preferred: string | null = null;
  if (coverRaw.startsWith("__pending:")) {
    const idx = Number(coverRaw.slice("__pending:".length));
    if (Number.isFinite(idx) && idx >= 0 && idx < uploaded.length) {
      preferred = uploaded[idx];
    }
  } else if (coverRaw) {
    preferred = coverRaw;
  }

  const photo_url = coverFromPhotos(photo_urls, preferred);
  return { photo_urls, photo_url };
}
