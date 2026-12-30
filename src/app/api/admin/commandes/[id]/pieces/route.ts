import { NextResponse } from "next/server";
import { requireManagerOrResponse } from "@/lib/auth/manager";
import { resolveOrderMemberIds } from "@/lib/admin-order-resolve";
import { isMissingColumnError } from "@/lib/costume-columns";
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
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  const { id } = await context.params;

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      {
        ok: true,
        sample: true,
        pieces: [
          {
            piece_id: "p-gloves",
            nom: "Gants blancs",
            categorie: "Accessoire",
            quantite: 16,
          },
          {
            piece_id: "p-veste",
            nom: "Veste principale",
            categorie: "Haut",
            quantite: 16,
          },
          {
            piece_id: "p-pantalon",
            nom: "Pantalon assorti",
            categorie: "Bas",
            quantite: 16,
          },
        ],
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
    if (!resolved.rows.some((r) => memberIds.includes(r.id))) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

    const lignesRes = await supabase
      .from("commande_lignes")
      .select("commande_id, costume_id, quantite")
      .in("commande_id", memberIds);

    const costumeQtys = new Map<string, number>();
    let usedLignes = false;

    if (!lignesRes.error && (lignesRes.data?.length ?? 0) > 0) {
      usedLignes = true;
      for (const l of lignesRes.data ?? []) {
        costumeQtys.set(
          l.costume_id,
          (costumeQtys.get(l.costume_id) ?? 0) + Number(l.quantite ?? 0),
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
        costumeQtys.set(
          row.costume_id,
          (costumeQtys.get(row.costume_id) ?? 0) +
            Math.max(0, Number(row.quantite_costumes ?? 0)),
        );
      }
    }

    const costumeIds = [...costumeQtys.keys()];
    if (!costumeIds.length) {
      return NextResponse.json(
        { ok: true, pieces: [] },
        { headers: NO_STORE },
      );
    }

    const { data: links, error: linksError } = await supabase
      .from("costume_pieces")
      .select(
        "costume_id, quantite_par_costume, pieces(id, nom, categorie)",
      )
      .in("costume_id", costumeIds);

    if (linksError) {
      const code = classifySupabaseError(linksError.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const totals = new Map<
      string,
      { piece_id: string; nom: string; categorie: string | null; quantite: number }
    >();

    for (const link of links ?? []) {
      const costumeQty = costumeQtys.get(link.costume_id) ?? 0;
      const per = Number(link.quantite_par_costume ?? 1);
      const piece = link.pieces as
        | { id: string; nom: string; categorie: string | null }
        | null
        | undefined;
      if (!piece?.id || costumeQty <= 0) continue;
      const add = per * costumeQty;
      const prev = totals.get(piece.id);
      if (prev) prev.quantite += add;
      else {
        totals.set(piece.id, {
          piece_id: piece.id,
          nom: piece.nom,
          categorie: piece.categorie,
          quantite: add,
        });
      }
    }

    const pieces = [...totals.values()].sort((a, b) =>
      a.nom.localeCompare(b.nom, "fr"),
    );

    return NextResponse.json({ ok: true, pieces }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur admin.";
    const code = classifySupabaseError(message);
    return NextResponse.json(
      { ok: false, message: messageForFailCode(code) },
      { status: 502, headers: NO_STORE },
    );
  }
}
