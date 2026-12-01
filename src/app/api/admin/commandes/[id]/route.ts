import { NextResponse } from "next/server";
import { requireViewerOrResponse } from "@/lib/auth/require-viewer";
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
    const { data: commande, error } = await supabase
      .from("commandes")
      .select(
        "id, client_nom, costume_id, quantite_costumes, date_debut, date_fin, statut",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      const code = classifySupabaseError(error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }
    if (!commande) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

    const lignesRes = await supabase
      .from("commande_lignes")
      .select("costume_id, quantite")
      .eq("commande_id", id);

    let rawLines: { costume_id: string; quantite: number }[] = [];
    if (!lignesRes.error && (lignesRes.data?.length ?? 0) > 0) {
      rawLines = (lignesRes.data ?? []).map((l) => ({
        costume_id: l.costume_id,
        quantite: Number(l.quantite ?? 0),
      }));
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
    } else if (commande.costume_id) {
      rawLines = [
        {
          costume_id: commande.costume_id,
          quantite: Number(commande.quantite_costumes ?? 1),
        },
      ];
    }

    const costumeIds = [...new Set(rawLines.map((l) => l.costume_id))];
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
          id: commande.id,
          client_nom: commande.client_nom,
          date_debut: commande.date_debut,
          date_fin: commande.date_fin,
          statut: commande.statut,
        },
        lines: rawLines.map((l) => {
          const c = byId.get(l.costume_id);
          return {
            costume_id: l.costume_id,
            nom: c?.nom ?? "Costume",
            quantite: l.quantite,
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
