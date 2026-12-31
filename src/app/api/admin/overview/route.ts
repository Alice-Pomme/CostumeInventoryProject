import { NextResponse } from "next/server";
import { requireManagerOrResponse } from "@/lib/auth/manager";
import { summarizeAdminOrders, type AdminOrderRaw } from "@/lib/admin-orders";
import { employePeutVoirCommande } from "@/lib/commande-manager-views";
import { isMissingColumnError } from "@/lib/costume-columns";
import { eachDateInclusive } from "@/lib/rental-dates";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { COMMANDE_STATUTS_RESERVANT } from "@/types/database";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

const SELECT_FULL =
  "id, client_nom, client_ville, costume_id, quantite_costumes, date_debut, date_fin, statut";
const SELECT_NO_VILLE =
  "id, client_nom, costume_id, quantite_costumes, date_debut, date_fin, statut";

function isReserving(statut: string): boolean {
  return COMMANDE_STATUTS_RESERVANT.includes(
    statut as (typeof COMMANDE_STATUTS_RESERVANT)[number],
  );
}

/** Red calendar days = rental début→fin only (never +hold). */
function rentalReservedDates(
  orders: Array<{
    statut: string;
    date_debut: string | null;
    date_fin: string | null;
  }>,
): string[] {
  const reservedDates = new Set<string>();
  for (const c of orders) {
    if (!isReserving(c.statut) || !c.date_debut || !c.date_fin) continue;
    for (const d of eachDateInclusive(c.date_debut, c.date_fin)) {
      reservedDates.add(d);
    }
  }
  return [...reservedDates].sort();
}

export async function GET(request: Request) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  const viewerRole = identity.role;

  if (!hasSupabaseEnv()) {
    const { SAMPLE_COMMANDES } = await import("@/lib/commande-sample");
    let commandes = SAMPLE_COMMANDES.map((c) => ({
      id: c.id,
      client_nom: c.client_nom,
      client_ville: null as string | null,
      date_debut: c.date_debut,
      date_fin: c.date_fin,
      statut: c.statut,
      costume_count: c.costume_count,
      member_ids: [c.id],
    }));
    if (viewerRole === "gestionnaire") {
      commandes = commandes.filter((c) => employePeutVoirCommande(c.statut));
    }
    return NextResponse.json(
      {
        ok: true,
        sample: true,
        role: viewerRole,
        reserved_dates: rentalReservedDates(commandes),
        commandes,
        warnings: [
          "Données d’exemple — liez Supabase pour les vraies commandes.",
        ],
      },
      { headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    const fullRes = await supabase
      .from("commandes")
      .select(SELECT_FULL)
      .order("date_debut", { ascending: false });

    let commandes = fullRes.data;
    let error = fullRes.error;
    if (error && isMissingColumnError(error.message)) {
      const fallback = await supabase
        .from("commandes")
        .select(SELECT_NO_VILLE)
        .order("date_debut", { ascending: false });
      commandes =
        fallback.data?.map((row) => ({
          ...row,
          client_ville: null as string | null,
        })) ?? null;
      error = fallback.error;
    }

    if (error) {
      const code = classifySupabaseError(error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const rows = (commandes ?? []) as unknown as AdminOrderRaw[];
    const ids = rows.map((c) => c.id);
    const lignesByCmd = new Map<
      string,
      { costume_id: string; quantite: number }[]
    >();
    let lignesReady = true;

    if (ids.length) {
      const lignesRes = await supabase
        .from("commande_lignes")
        .select("commande_id, costume_id, quantite")
        .in("commande_id", ids);
      if (lignesRes.error) {
        const msg = lignesRes.error.message.toLowerCase();
        if (
          isMissingColumnError(lignesRes.error.message) ||
          msg.includes("commande_lignes") ||
          msg.includes("does not exist")
        ) {
          lignesReady = false;
        } else {
          const code = classifySupabaseError(lignesRes.error.message);
          return NextResponse.json(
            { ok: false, message: messageForFailCode(code) },
            { status: 502, headers: NO_STORE },
          );
        }
      } else {
        for (const row of lignesRes.data ?? []) {
          const list = lignesByCmd.get(row.commande_id) ?? [];
          list.push({
            costume_id: row.costume_id,
            quantite: Number(row.quantite ?? 0),
          });
          lignesByCmd.set(row.commande_id, list);
        }
      }
    }

    let summary = summarizeAdminOrders(rows, lignesByCmd);
    if (viewerRole === "gestionnaire") {
      summary = summary.filter((c) => employePeutVoirCommande(c.statut));
    }

    return NextResponse.json(
      {
        ok: true,
        role: viewerRole,
        reserved_dates: rentalReservedDates(summary),
        commandes: summary,
        warnings: lignesReady
          ? []
          : [
              "Compatibilité: table lignes absente — regroupement approximatif.",
            ],
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur admin.";
    const code = classifySupabaseError(message);
    return NextResponse.json(
      { ok: false, message: messageForFailCode(code) },
      { status: 502, headers: NO_STORE },
    );
  }
}