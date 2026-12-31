import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { datesOverlap } from "@/lib/availability";
import { isMissingColumnError } from "@/lib/costume-columns";
import {
  reservationLockEnd,
  reservationLockStart,
} from "@/lib/rental-dates";
import {
  COMMANDE_STATUTS_RESERVANT,
  type CommandeStatut,
} from "@/types/database";

export type CostumeStock = {
  id: string;
  total: number;
  reserved: number;
  disponible: number;
};

type CommandeRow = {
  id: string;
  costume_id: string | null;
  quantite_costumes: number | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string | null;
};

type LigneRow = {
  commande_id: string;
  costume_id: string;
  quantite: number | null;
};

function isReserving(statut: string | null): boolean {
  const s = (statut ?? "brouillon") as CommandeStatut;
  return COMMANDE_STATUTS_RESERVANT.includes(s);
}

/**
 * Reserved quantities per costume for overlapping active commandes.
 * Prefers commande_lignes; falls back to commandes.costume_id.
 */
export async function reservedByCostumeForDates(
  supabase: SupabaseClient,
  debut: string,
  fin: string,
  excludeCommandeId?: string | null,
): Promise<{ reserved: Map<string, number>; lignesReady: boolean }> {
  const { data: commandes, error } = await supabase
    .from("commandes")
    .select("id, costume_id, quantite_costumes, date_debut, date_fin, statut")
    .not("statut", "eq", "annulee")
    .not("statut", "eq", "terminee");

  if (error) {
    throw new Error(error.message);
  }

  const overlapping = ((commandes ?? []) as CommandeRow[]).filter((c) => {
    if (excludeCommandeId && c.id === excludeCommandeId) return false;
    if (!c.date_debut || !c.date_fin) return false;
    if (!isReserving(c.statut)) return false;
    // First-come lock: 4 days before début + rental + 4 days after fin.
    return datesOverlap(
      debut,
      fin,
      reservationLockStart(c.date_debut),
      reservationLockEnd(c.date_fin),
    );
  });

  const reserved = new Map<string, number>();
  if (!overlapping.length) {
    return { reserved, lignesReady: true };
  }

  const commandeIds = overlapping.map((c) => c.id);
  const lignesRes = await supabase
    .from("commande_lignes")
    .select("commande_id, costume_id, quantite")
    .in("commande_id", commandeIds);

  if (!lignesRes.error) {
    const lignes = (lignesRes.data ?? []) as LigneRow[];
    if (lignes.length) {
      for (const line of lignes) {
        const qty = Math.max(0, Number(line.quantite ?? 0));
        if (!line.costume_id || qty <= 0) continue;
        reserved.set(
          line.costume_id,
          (reserved.get(line.costume_id) ?? 0) + qty,
        );
      }
      // Also count legacy single-costume commandes with no lines
      const withLines = new Set(lignes.map((l) => l.commande_id));
      for (const c of overlapping) {
        if (withLines.has(c.id)) continue;
        if (!c.costume_id) continue;
        const qty = Math.max(0, Number(c.quantite_costumes ?? 0));
        if (qty <= 0) continue;
        reserved.set(c.costume_id, (reserved.get(c.costume_id) ?? 0) + qty);
      }
      return { reserved, lignesReady: true };
    }
    // Table exists but empty for these ids — use costume_id columns
  } else if (!isMissingColumnError(lignesRes.error.message)
    && !lignesRes.error.message.toLowerCase().includes("commande_lignes")
    && !lignesRes.error.message.toLowerCase().includes("does not exist")
    && !lignesRes.error.message.toLowerCase().includes("schema cache")) {
    throw new Error(lignesRes.error.message);
  }

  for (const c of overlapping) {
    if (!c.costume_id) continue;
    const qty = Math.max(0, Number(c.quantite_costumes ?? 0));
    if (qty <= 0) continue;
    reserved.set(c.costume_id, (reserved.get(c.costume_id) ?? 0) + qty);
  }

  return {
    reserved,
    lignesReady: !lignesRes.error,
  };
}

export function stockFromTotals(
  costumeId: string,
  total: number,
  reserved: Map<string, number>,
): CostumeStock {
  const t = Math.max(0, total);
  const r = reserved.get(costumeId) ?? 0;
  return {
    id: costumeId,
    total: t,
    reserved: r,
    disponible: Math.max(0, t - r),
  };
}
