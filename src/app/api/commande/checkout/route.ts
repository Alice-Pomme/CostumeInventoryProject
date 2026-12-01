import { NextResponse } from "next/server";
import { requireViewerOrResponse } from "@/lib/auth/require-viewer";
import {
  reservedByCostumeForDates,
  stockFromTotals,
} from "@/lib/costume-availability";
import { isMissingColumnError } from "@/lib/costume-columns";
import { isIsoDate } from "@/lib/rental-dates";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

type CartLine = { costumeId: string; quantite: number };

export async function POST(request: Request) {
  const identity = await requireViewerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion Cursor requise." },
      { status: 401, headers: NO_STORE },
    );
  }
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { ok: false, message: messageForFailCode("not_configured") },
      { status: 503, headers: NO_STORE },
    );
  }

  let body: {
    client_nom?: unknown;
    debut?: unknown;
    fin?: unknown;
    lines?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Requête invalide." },
      { status: 400, headers: NO_STORE },
    );
  }

  const clientNom = String(body.client_nom ?? "").trim();
  const debut = String(body.debut ?? "").trim();
  const fin = String(body.fin ?? "").trim();
  if (!clientNom) {
    return NextResponse.json(
      { ok: false, message: "Le nom du client est obligatoire." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!isIsoDate(debut) || !isIsoDate(fin) || fin < debut) {
    return NextResponse.json(
      { ok: false, message: "Période de location invalide." },
      { status: 400, headers: NO_STORE },
    );
  }

  const rawLines = Array.isArray(body.lines) ? body.lines : [];
  const lines: CartLine[] = [];
  const seen = new Set<string>();
  for (const item of rawLines) {
    if (!item || typeof item !== "object") continue;
    const costumeId = String(
      (item as { costumeId?: unknown }).costumeId ?? "",
    ).trim();
    const quantite = Math.max(
      1,
      Number((item as { quantite?: unknown }).quantite) || 0,
    );
    if (!costumeId || quantite <= 0 || seen.has(costumeId)) continue;
    seen.add(costumeId);
    lines.push({ costumeId, quantite });
  }
  if (!lines.length) {
    return NextResponse.json(
      { ok: false, message: "Le panier est vide." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    const ids = lines.map((l) => l.costumeId);
    const { data: costumes, error: cErr } = await supabase
      .from("costumes")
      .select("id, nom, nombre")
      .in("id", ids);
    if (cErr) {
      const code = classifySupabaseError(cErr.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }
    if ((costumes ?? []).length !== ids.length) {
      return NextResponse.json(
        { ok: false, message: "Un costume du panier est introuvable." },
        { status: 400, headers: NO_STORE },
      );
    }

    const { reserved } = await reservedByCostumeForDates(
      supabase,
      debut,
      fin,
    );
    const byId = new Map((costumes ?? []).map((c) => [c.id, c]));
    for (const line of lines) {
      const c = byId.get(line.costumeId)!;
      const total = Math.max(0, Number(c.nombre ?? 1) || 1);
      const stock = stockFromTotals(line.costumeId, total, reserved);
      if (line.quantite > stock.disponible) {
        return NextResponse.json(
          {
            ok: false,
            message: `Stock insuffisant pour « ${c.nom} » (${stock.disponible} disponible${stock.disponible > 1 ? "s" : ""}).`,
          },
          { status: 409, headers: NO_STORE },
        );
      }
    }

    const first = lines[0];
    const totalQty = lines.reduce((s, l) => s + l.quantite, 0);
    const { data: commande, error: insertErr } = await supabase
      .from("commandes")
      .insert({
        client_nom: clientNom,
        costume_id: first.costumeId,
        quantite_costumes: totalQty,
        date_debut: debut,
        date_fin: fin,
        statut: "brouillon",
      })
      .select("id")
      .single();

    if (insertErr || !commande) {
      const code = classifySupabaseError(insertErr?.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const ligneRows = lines.map((l) => ({
      commande_id: commande.id,
      costume_id: l.costumeId,
      quantite: l.quantite,
    }));

    const lignesInsert = await supabase
      .from("commande_lignes")
      .insert(ligneRows);

    if (lignesInsert.error) {
      const msg = lignesInsert.error.message.toLowerCase();
      const missing =
        isMissingColumnError(lignesInsert.error.message) ||
        msg.includes("commande_lignes") ||
        msg.includes("does not exist") ||
        msg.includes("schema cache");

      if (!missing) {
        await supabase.from("commandes").delete().eq("id", commande.id);
        const code = classifySupabaseError(lignesInsert.error.message);
        return NextResponse.json(
          { ok: false, message: messageForFailCode(code) },
          { status: 502, headers: NO_STORE },
        );
      }

      // Fallback: one commande per line (legacy schema)
      await supabase.from("commandes").delete().eq("id", commande.id);
      const createdIds: string[] = [];
      for (const line of lines) {
        const res = await supabase
          .from("commandes")
          .insert({
            client_nom: clientNom,
            costume_id: line.costumeId,
            quantite_costumes: line.quantite,
            date_debut: debut,
            date_fin: fin,
            statut: "brouillon",
          })
          .select("id")
          .single();
        if (res.error || !res.data) {
          for (const id of createdIds) {
            await supabase.from("commandes").delete().eq("id", id);
          }
          const code = classifySupabaseError(res.error?.message);
          return NextResponse.json(
            { ok: false, message: messageForFailCode(code) },
            { status: 502, headers: NO_STORE },
          );
        }
        createdIds.push(res.data.id);
      }
      return NextResponse.json(
        {
          ok: true,
          commande_ids: createdIds,
          primary_id: createdIds[0],
          lignesReady: false,
          warning:
            "Commande créée sans table lignes — une commande par costume. Exécutez docs/sql/commande-lignes.sql.",
        },
        { headers: NO_STORE },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        commande_ids: [commande.id],
        primary_id: commande.id,
        lignesReady: true,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Échec de la commande.";
    const code = classifySupabaseError(message);
    return NextResponse.json(
      { ok: false, message: messageForFailCode(code) },
      { status: 502, headers: NO_STORE },
    );
  }
}
