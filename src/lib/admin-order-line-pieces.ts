import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type OrderLinePiece = {
  piece_id: string;
  nom: string;
  categorie: string | null;
  quantite_par_costume: number;
  quantite: number;
  notes: string | null;
  ordre_habillage: number | null;
};

/**
 * Load pièce details for each costume qty on an order (per-costume lists).
 */
export async function loadPiecesForCostumeQtys(
  supabase: SupabaseClient,
  costumeQtys: Map<string, number>,
): Promise<Map<string, OrderLinePiece[]>> {
  const result = new Map<string, OrderLinePiece[]>();
  const costumeIds = [...costumeQtys.keys()];
  if (!costumeIds.length) return result;

  const { data: links, error } = await supabase
    .from("costume_pieces")
    .select(
      "costume_id, quantite_par_costume, ordre_habillage, notes, pieces(id, nom, categorie)",
    )
    .in("costume_id", costumeIds);

  if (error) throw new Error(error.message);

  for (const link of links ?? []) {
    const costumeId = String(link.costume_id ?? "").trim();
    if (!costumeId) continue;
    const costumeQty = costumeQtys.get(costumeId) ?? 0;
    if (costumeQty <= 0) continue;
    const piece = link.pieces as
      | { id: string; nom: string; categorie: string | null }
      | { id: string; nom: string; categorie: string | null }[]
      | null
      | undefined;
    const p = Array.isArray(piece) ? piece[0] : piece;
    if (!p?.id) continue;
    const per = Math.max(1, Number(link.quantite_par_costume ?? 1));
    const list = result.get(costumeId) ?? [];
    list.push({
      piece_id: p.id,
      nom: p.nom,
      categorie: p.categorie,
      quantite_par_costume: per,
      quantite: per * costumeQty,
      notes: typeof link.notes === "string" ? link.notes : null,
      ordre_habillage:
        link.ordre_habillage == null ? null : Number(link.ordre_habillage),
    });
    result.set(costumeId, list);
  }

  for (const [costumeId, list] of result) {
    list.sort((a, b) => {
      const oa = a.ordre_habillage ?? 999;
      const ob = b.ordre_habillage ?? 999;
      if (oa !== ob) return oa - ob;
      return a.nom.localeCompare(b.nom, "fr");
    });
    result.set(costumeId, list);
  }

  return result;
}

/** Sample-mode pièces for each costume line. */
export function samplePiecesForCostume(
  costumeId: string,
  quantite: number,
): OrderLinePiece[] {
  // Shared sample kit — same structure as commande-sample SAMPLE_PIECES.
  const kit: Omit<OrderLinePiece, "quantite">[] = [
    {
      piece_id: "p1",
      nom: "Veste principale",
      categorie: "Haut",
      quantite_par_costume: 1,
      notes: "Enfiler en premier",
      ordre_habillage: 1,
    },
    {
      piece_id: "p2",
      nom: "Pantalon assorti",
      categorie: "Bas",
      quantite_par_costume: 1,
      notes: null,
      ordre_habillage: 2,
    },
    {
      piece_id: "p3",
      nom: "Chapeau / coiffe",
      categorie: "Accessoire",
      quantite_par_costume: 1,
      notes: "Accessoire fragile",
      ordre_habillage: 3,
    },
  ];
  if (costumeId === "sample-fee") {
    return [
      {
        piece_id: "p-ailes",
        nom: "Ailes de fée",
        categorie: "Accessoire",
        quantite_par_costume: 1,
        quantite: quantite,
        notes: null,
        ordre_habillage: 1,
      },
      {
        piece_id: "p-robe",
        nom: "Robe légère",
        categorie: "Haut",
        quantite_par_costume: 1,
        quantite: quantite,
        notes: null,
        ordre_habillage: 2,
      },
    ];
  }
  return kit.map((p) => ({
    ...p,
    quantite: p.quantite_par_costume * quantite,
  }));
}
