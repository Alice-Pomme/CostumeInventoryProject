import { triCommandesParStatut } from "@/lib/commande-manager-views";

/** Group admin order rows so multi-costume carts show as one commande. */

export type AdminOrderRaw = {
  id: string;
  client_nom: string | null;
  client_adresse?: string | null;
  client_ville?: string | null;
  client_email?: string | null;
  client_telephone?: string | null;
  costume_id: string | null;
  quantite_costumes: number | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string | null;
};

export type AdminOrderSummary = {
  id: string;
  client_nom: string | null;
  client_ville: string | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string;
  costume_count: number;
  /** All commande row ids that form this logical order (legacy multi-row). */
  member_ids: string[];
};

function legacyGroupKey(c: AdminOrderRaw): string {
  return [
    (c.client_nom ?? "").trim().toLowerCase(),
    c.date_debut ?? "",
    c.date_fin ?? "",
    c.statut ?? "brouillon",
  ].join("|");
}

/**
 * Prefer commande_lignes as the unit of an order.
 * Legacy checkout (no lignes table) wrote one commande row per costume —
 * collapse those into a single admin list entry.
 */
export function summarizeAdminOrders(
  commandes: AdminOrderRaw[],
  lignesByCmd: Map<string, { costume_id: string; quantite: number }[]>,
): AdminOrderSummary[] {
  const withLignes: AdminOrderSummary[] = [];
  const legacy: AdminOrderRaw[] = [];

  for (const c of commandes) {
    const lines = lignesByCmd.get(c.id);
    if (lines && lines.length > 0) {
      withLignes.push({
        id: c.id,
        client_nom: c.client_nom,
        client_ville: c.client_ville ?? null,
        date_debut: c.date_debut,
        date_fin: c.date_fin,
        statut: c.statut ?? "brouillon",
        costume_count: lines.reduce((s, l) => s + Math.max(0, l.quantite), 0),
        member_ids: [c.id],
      });
    } else {
      legacy.push(c);
    }
  }

  const groups = new Map<string, AdminOrderRaw[]>();
  for (const c of legacy) {
    const key = legacyGroupKey(c);
    const list = groups.get(key) ?? [];
    list.push(c);
    groups.set(key, list);
  }

  const groupedLegacy: AdminOrderSummary[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
    const primary = sorted[0];
    groupedLegacy.push({
      id: primary.id,
      client_nom: primary.client_nom,
      client_ville: primary.client_ville ?? null,
      date_debut: primary.date_debut,
      date_fin: primary.date_fin,
      statut: primary.statut ?? "brouillon",
      costume_count: sorted.reduce(
        (s, c) => s + Math.max(0, Number(c.quantite_costumes ?? 0)),
        0,
      ),
      member_ids: sorted.map((c) => c.id),
    });
  }

  return [...withLignes, ...groupedLegacy].sort((a, b) => {
    const byStatut = triCommandesParStatut(
      { statut: a.statut, date_debut: a.date_debut },
      { statut: b.statut, date_debut: b.date_debut },
    );
    if (byStatut !== 0) return byStatut;
    return a.id.localeCompare(b.id);
  });
}

/** Resolve all commande ids that belong to the same logical order as `id`. */
export function memberIdsForCommande(
  id: string,
  commandes: AdminOrderRaw[],
  lignesByCmd: Map<string, { costume_id: string; quantite: number }[]>,
): string[] {
  const summaries = summarizeAdminOrders(commandes, lignesByCmd);
  const hit = summaries.find((s) => s.member_ids.includes(id));
  return hit?.member_ids ?? [id];
}
