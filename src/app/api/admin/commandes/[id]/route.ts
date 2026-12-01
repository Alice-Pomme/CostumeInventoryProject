import { NextResponse } from "next/server";
import { requireViewerOrResponse } from "@/lib/auth/require-viewer";
import { resolveOrderMemberIds } from "@/lib/admin-order-resolve";
import { isMissingColumnError } from "@/lib/costume-columns";
import { prixFromRow } from "@/lib/costume-size";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const identity = await requireViewerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion Cursor requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  const { id } = await context.params;

  if (!hasSupabaseEnv()) {
    const { SAMPLE_COMMANDES } = await import("@/lib/commande-sample");
    const cmd = SAMPLE_COMMANDES.find((c) => c.id === id);
    if (!cmd) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }
    return NextResponse.json(
      {
        ok: true,
        sample: true,
        commande: {
          id: cmd.id,
          client_nom: cmd.client_nom,
          date_debut: cmd.date_debut,
          date_fin: cmd.date_fin,
          statut: cmd.statut,
        },
        lines: cmd.lines.map((l) => ({
          costume_id: l.costume_id,
          nom: l.nom,
          quantite: l.quantite,
          prix_location: l.prix_location,
        })),
      },
      { headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    const resolved = await resolveOrderMemberIds(supabase, id);
    if (resolved.error) {
      const code = classifySupabaseError(resolved.error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const memberIds = resolved.memberIds;
    const primary =
      resolved.rows.find((r) => r.id === id) ??
      resolved.rows.find((r) => memberIds.includes(r.id));
    if (!primary) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

    const lignesRes = await supabase
      .from("commande_lignes")
      .select("commande_id, costume_id, quantite")
      .in("commande_id", memberIds);

    const qtyByCostume = new Map<string, number>();
    let usedLignes = false;

    if (!lignesRes.error && (lignesRes.data?.length ?? 0) > 0) {
      usedLignes = true;
      for (const l of lignesRes.data ?? []) {
        qtyByCostume.set(
          l.costume_id,
          (qtyByCostume.get(l.costume_id) ?? 0) + Number(l.quantite ?? 0),
        );
      }
    } else if (
      lignesRes.error &&
      !isMissingColumnError(lignesRes.error.message) &&
      !lignesRes.error.message.toLowerCase().includes("commande_lignes") &&
      !lignesRes.error.message.toLowerCase().includes("does not exist")
    ) {
      const code = classifySupabaseError(lignesRes.error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    if (!usedLignes) {
      for (const row of resolved.rows) {
        if (!memberIds.includes(row.id) || !row.costume_id) continue;
        qtyByCostume.set(
          row.costume_id,
          (qtyByCostume.get(row.costume_id) ?? 0) +
            Math.max(0, Number(row.quantite_costumes ?? 0)),
        );
      }
    }

    const costumeIds = [...qtyByCostume.keys()];
    const { data: costumes } = costumeIds.length
      ? await supabase
          .from("costumes")
          .select("id, nom, prix_location")
          .in("id", costumeIds)
      : { data: [] as { id: string; nom: string; prix_location: unknown }[] };

    const byId = new Map((costumes ?? []).map((c) => [c.id, c]));

    return NextResponse.json(
      {
        ok: true,
        commande: {
          id: primary.id,
          client_nom: primary.client_nom,
          date_debut: primary.date_debut,
          date_fin: primary.date_fin,
          statut: primary.statut,
        },
        member_ids: memberIds,
        lines: [...qtyByCostume.entries()].map(([costume_id, quantite]) => {
          const c = byId.get(costume_id);
          return {
            costume_id,
            nom: c?.nom ?? "Costume",
            quantite,
            prix_location: prixFromRow(c?.prix_location),
          };
        }),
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
