/** Client-safe helpers for costume photo lists. */

export function costumePhotoUrls(costume: {
  photo_url?: string | null;
  photo_urls?: string[] | null;
}): string[] {
  if (Array.isArray(costume.photo_urls) && costume.photo_urls.length) {
    return costume.photo_urls.map((u) => String(u ?? "").trim()).filter(Boolean);
  }
  const single = (costume.photo_url ?? "").trim();
  return single ? [single] : [];
}
