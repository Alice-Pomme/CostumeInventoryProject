import { NextResponse } from "next/server";
import { requireViewerOrResponse } from "@/lib/auth/require-viewer";
import { summarizeAdminOrders, type AdminOrderRaw } from "@/lib/admin-orders";
import { isMissingColumnError } from "@/lib/costume-columns";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { COMMANDE_STATUTS_RESERVANT } from "@/types/database";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

function eachDateInclusive(debut: string, fin: string): string[] {
  const out: string[] = [];
  const cur = new Date(`${debut}T12:00:00`);
  const end = new Date(`${fin}T12:00:00`);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime())) return out;
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

export async function GET(request: Request) {
  const identity = await requireViewerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion Cursor requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  if (!hasSupabaseEnv()) {
    const { SAMPLE_COMMANDES } = await import("@/lib/commande-sample");
    const reservedDates = new Set<string>();
    for (const cmd of SAMPLE_COMMANDES) {
      // Calendar: rental dates only (hold days stay off the red paint).
      for (const d of eachDateInclusive(cmd.date_debut, cmd.date_fin)) {
        reservedDates.add(d);
      }
    }
    return NextResponse.json(
      {
        ok: true,
        sample: true,
        reserved_dates: [...reservedDates].sort(),
        commandes: SAMPLE_COMMANDES.map((c) => ({
          id: c.id,
          client_nom: c.client_nom,
          date_debut: c.date_debut,
          date_fin: c.date_fin,
          statut: c.statut,
          costume_count: c.costume_count,
          member_ids: [c.id],
        })),
        warnings: [
          "Données d’exemple admin — liez Supabase pour les vraies commandes.",
        ],
      },
      { headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    const { data: commandes, error } = await supabase
      .from("commandes")
      .select(
        "id, client_nom, costume_id, quantite_costumes, date_debut, date_fin, statut",
      )
      .order("date_debut", { ascending: false });

    if (error) {
      const code = classifySupabaseError(error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const rows = (commandes ?? []) as AdminOrderRaw[];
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

    const summary = summarizeAdminOrders(rows, lignesByCmd);

    const reservedDates = new Set<string>();
    for (const c of summary) {
      const reserving = COMMANDE_STATUTS_RESERVANT.includes(
        c.statut as (typeof COMMANDE_STATUTS_RESERVANT)[number],
      );
      if (reserving && c.date_debut && c.date_fin) {
        for (const d of eachDateInclusive(c.date_debut, c.date_fin)) {
          reservedDates.add(d);
        }
      }
    }

    return NextResponse.json(
      {
        ok: true,
        reserved_dates: [...reservedDates].sort(),
        commandes: summary,
        warnings: lignesReady
          ? []
          : [
              "Table commande_lignes absente — commandes multi-costumes regroupées par client/dates. Exécutez docs/sql/commande-lignes.sql.",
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
