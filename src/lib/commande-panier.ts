/** Client-side cart for the Commande catalog (localStorage). */

import type { RentalDates } from "@/lib/rental-dates";

export const PANIER_STORAGE_KEY = "costume-commande-panier-v1";

export type PanierLine = {
  costumeId: string;
  nom: string;
  photo_url: string | null;
  quantite: number;
  prix_location: number;
  tranches_age?: string[];
  tranche_age?: string | null;
};

export type PanierState = {
  debut: string;
  fin: string;
  lines: PanierLine[];
};

export function emptyPanier(dates: RentalDates): PanierState {
  return { debut: dates.debut, fin: dates.fin, lines: [] };
}

export function readPanier(): PanierState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PANIER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PanierState;
    if (!parsed?.debut || !parsed?.fin || !Array.isArray(parsed.lines)) {
      return null;
    }
    return {
      debut: parsed.debut,
      fin: parsed.fin,
      lines: parsed.lines
        .map((l) => ({
          costumeId: String(l.costumeId ?? ""),
          nom: String(l.nom ?? ""),
          photo_url: l.photo_url ? String(l.photo_url) : null,
          quantite: Math.max(1, Number(l.quantite) || 1),
          prix_location: Math.max(
            0,
            Number((l as { prix_location?: unknown }).prix_location) || 225,
          ),
          tranches_age: Array.isArray((l as { tranches_age?: unknown }).tranches_age)
            ? ((l as { tranches_age: unknown[] }).tranches_age.map(String))
            : undefined,
          tranche_age:
            typeof (l as { tranche_age?: unknown }).tranche_age === "string"
              ? String((l as { tranche_age: string }).tranche_age)
              : null,
        }))
        .filter((l) => l.costumeId && l.nom),
    };
  } catch {
    return null;
  }
}

export function writePanier(state: PanierState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PANIER_STORAGE_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event("commande-panier-changed"));
}

export function clearPanier(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(PANIER_STORAGE_KEY);
  window.dispatchEvent(new Event("commande-panier-changed"));
}

export function panierCount(state: PanierState | null): number {
  if (!state) return 0;
  return state.lines.reduce((sum, l) => sum + l.quantite, 0);
}

export function upsertPanierLine(
  dates: RentalDates,
  line: PanierLine,
  maxAvailable: number,
): PanierState {
  const current = readPanier();
  const base =
    current && current.debut === dates.debut && current.fin === dates.fin
      ? current
      : emptyPanier(dates);

  const qty = Math.min(Math.max(1, line.quantite), Math.max(0, maxAvailable));
  if (qty <= 0) return base;

  const idx = base.lines.findIndex((l) => l.costumeId === line.costumeId);
  const nextLines = [...base.lines];
  if (idx >= 0) {
    nextLines[idx] = {
      ...nextLines[idx],
      nom: line.nom,
      photo_url: line.photo_url,
      prix_location: line.prix_location,
      quantite: Math.min(
        nextLines[idx].quantite + qty,
        Math.max(0, maxAvailable),
      ),
    };
    if (nextLines[idx].quantite <= 0) nextLines.splice(idx, 1);
  } else {
    nextLines.push({ ...line, quantite: qty });
  }
  const next = { ...base, lines: nextLines };
  writePanier(next);
  return next;
}

export function setPanierLineQty(
  costumeId: string,
  quantite: number,
  maxAvailable: number,
): PanierState | null {
  const current = readPanier();
  if (!current) return null;
  const qty = Math.min(Math.max(0, quantite), Math.max(0, maxAvailable));
  const next = {
    ...current,
    lines:
      qty <= 0
        ? current.lines.filter((l) => l.costumeId !== costumeId)
        : current.lines.map((l) =>
            l.costumeId === costumeId ? { ...l, quantite: qty } : l,
          ),
  };
  writePanier(next);
  return next;
}
