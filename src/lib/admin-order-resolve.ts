import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  memberIdsForCommande,
  type AdminOrderRaw,
} from "@/lib/admin-orders";
import { isMissingColumnError } from "@/lib/costume-columns";

/**
 * Resolve all commande row ids for a logical order (lignes or legacy siblings).
 */
export async function resolveOrderMemberIds(
  supabase: SupabaseClient,
  id: string,
): Promise<{
  memberIds: string[];
  rows: AdminOrderRaw[];
  error: { message: string } | null;
}> {
  const { data: all, error } = await supabase
    .from("commandes")
    .select(
      "id, client_nom, costume_id, quantite_costumes, date_debut, date_fin, statut",
    );

  if (error) {
    return { memberIds: [id], rows: [], error };
  }

  const rows = (all ?? []) as AdminOrderRaw[];
  if (!rows.some((r) => r.id === id)) {
    return { memberIds: [id], rows: [], error: null };
  }

  const ids = rows.map((r) => r.id);
  const lignesByCmd = new Map<
    string,
    { costume_id: string; quantite: number }[]
  >();

  if (ids.length) {
    const lignesRes = await supabase
      .from("commande_lignes")
      .select("commande_id, costume_id, quantite")
      .in("commande_id", ids);
    if (
      !lignesRes.error &&
      lignesRes.data
    ) {
      for (const row of lignesRes.data) {
        const list = lignesByCmd.get(row.commande_id) ?? [];
        list.push({
          costume_id: row.costume_id,
          quantite: Number(row.quantite ?? 0),
        });
        lignesByCmd.set(row.commande_id, list);
      }
    } else if (
      lignesRes.error &&
      !isMissingColumnError(lignesRes.error.message) &&
      !lignesRes.error.message.toLowerCase().includes("commande_lignes") &&
      !lignesRes.error.message.toLowerCase().includes("does not exist")
    ) {
      return { memberIds: [id], rows, error: lignesRes.error };
    }
  }

  return {
    memberIds: memberIdsForCommande(id, rows, lignesByCmd),
    rows,
    error: null,
  };
}
