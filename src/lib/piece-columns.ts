/** Piece selects that tolerate a missing `couleur` column. */

export const PIECE_SELECT_LIST =
  "id, nom, categorie, couleur, stock_total, photo_url, notes";

export const PIECE_SELECT_LIST_BASE =
  "id, nom, categorie, stock_total, photo_url, notes";

export const PIECE_SELECT_DETAIL =
  "id, nom, categorie, couleur, stock_total, photo_url, notes";

export const PIECE_SELECT_DETAIL_BASE =
  "id, nom, categorie, stock_total, photo_url, notes";

export function isMissingCouleurError(
  message: string | null | undefined,
): boolean {
  if (!message) return false;
  return message.toLowerCase().includes("couleur");
}

export function couleurFromRow(row: Record<string, unknown>): string | null {
  if (typeof row.couleur === "string") {
    const value = row.couleur.trim();
    return value.length ? value : null;
  }
  return null;
}
