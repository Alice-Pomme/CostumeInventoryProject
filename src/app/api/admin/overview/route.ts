import { NextResponse } from "next/server";
import { requireViewerOrResponse } from "@/lib/auth/require-viewer";
import { isMissingColumnError } from "@/lib/costume-columns";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { reservationHoldEnd } from "@/lib/rental-dates";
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
      for (const d of eachDateInclusive(
        cmd.date_debut,
        reservationHoldEnd(cmd.date_fin),
      )) {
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

    const ids = (commandes ?? []).map((c) => c.id);
    let lignesByCmd = new Map<string, { costume_id: string; quantite: number }[]>();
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

    const reservedDates = new Set<string>();
    const summary = (commandes ?? []).map((c) => {
      const statut = c.statut ?? "brouillon";
      const reserving = COMMANDE_STATUTS_RESERVANT.includes(
        statut as (typeof COMMANDE_STATUTS_RESERVANT)[number],
      );
      if (reserving && c.date_debut && c.date_fin) {
        for (const d of eachDateInclusive(
          c.date_debut,
          reservationHoldEnd(c.date_fin),
        )) {
          reservedDates.add(d);
        }
      }
      const lines = lignesByCmd.get(c.id);
      const costume_count = lines?.length
        ? lines.reduce((s, l) => s + Math.max(0, l.quantite), 0)
        : Number(c.quantite_costumes ?? 0);
      return {
        id: c.id,
        client_nom: c.client_nom,
        date_debut: c.date_debut,
        date_fin: c.date_fin,
        statut,
        costume_count,
      };
    });

    return NextResponse.json(
      {
        ok: true,
        reserved_dates: [...reservedDates].sort(),
        commandes: summary,
        warnings: lignesReady
          ? []
          : [
              "Table commande_lignes absente — compteurs basés sur quantite_costumes. Exécutez docs/sql/commande-lignes.sql.",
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
