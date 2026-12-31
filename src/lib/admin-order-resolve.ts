import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  memberIdsForCommande,
  type AdminOrderRaw,
} from "@/lib/admin-orders";
import { isMissingColumnError } from "@/lib/costume-columns";

const SELECT_WITH_CONTACT =
  "id, client_nom, client_adresse, client_ville, client_email, client_telephone, costume_id, quantite_costumes, date_debut, date_fin, statut";

const SELECT_WITH_CONTACT_NO_VILLE =
  "id, client_nom, client_adresse, client_email, client_telephone, costume_id, quantite_costumes, date_debut, date_fin, statut";

const SELECT_BASE =
  "id, client_nom, costume_id, quantite_costumes, date_debut, date_fin, statut";

async function loadCommandeRows(
  supabase: SupabaseClient,
): Promise<{ rows: AdminOrderRaw[]; error: { message: string } | null }> {
  const full = await supabase.from("commandes").select(SELECT_WITH_CONTACT);
  if (!full.error) {
    return { rows: (full.data ?? []) as AdminOrderRaw[], error: null };
  }
  if (!isMissingColumnError(full.error.message)) {
    return { rows: [], error: full.error };
  }
  const noVille = await supabase
    .from("commandes")
    .select(SELECT_WITH_CONTACT_NO_VILLE);
  if (!noVille.error) {
    return { rows: (noVille.data ?? []) as AdminOrderRaw[], error: null };
  }
  if (!isMissingColumnError(noVille.error.message)) {
    return { rows: [], error: noVille.error };
  }
  const base = await supabase.from("commandes").select(SELECT_BASE);
  if (base.error) {
    return { rows: [], error: base.error };
  }
  return { rows: (base.data ?? []) as AdminOrderRaw[], error: null };
}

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
  const loaded = await loadCommandeRows(supabase);
  if (loaded.error) {
    return { memberIds: [id], rows: [], error: loaded.error };
  }

  const rows = loaded.rows;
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
    if (!lignesRes.error && lignesRes.data) {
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
