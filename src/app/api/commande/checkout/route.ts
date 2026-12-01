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

type ClientContact = {
  client_nom: string;
  client_adresse: string;
  client_email: string;
  client_telephone: string;
};

type CommandeInsert = ClientContact & {
  costume_id: string;
  quantite_costumes: number;
  date_debut: string;
  date_fin: string;
  statut: string;
};

async function insertCommande(
  supabase: ReturnType<typeof createServiceClient>,
  row: CommandeInsert,
): Promise<{ id: string | null; error: { message: string } | null; contactSkipped: boolean }> {
  const full = await supabase
    .from("commandes")
    .insert(row)
    .select("id")
    .single();
  if (!full.error && full.data) {
    return { id: full.data.id, error: null, contactSkipped: false };
  }
  if (!isMissingColumnError(full.error?.message)) {
    return { id: null, error: full.error, contactSkipped: false };
  }

  const { client_adresse: _a, client_email: _e, client_telephone: _t, ...legacy } =
    row;
  const retry = await supabase
    .from("commandes")
    .insert(legacy)
    .select("id")
    .single();
  if (!retry.error && retry.data) {
    return { id: retry.data.id, error: null, contactSkipped: true };
  }
  return { id: null, error: retry.error ?? full.error, contactSkipped: true };
}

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
    client_adresse?: unknown;
    client_email?: unknown;
    client_telephone?: unknown;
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

  const contact: ClientContact = {
    client_nom: String(body.client_nom ?? "").trim(),
    client_adresse: String(body.client_adresse ?? "").trim(),
    client_email: String(body.client_email ?? "").trim(),
    client_telephone: String(body.client_telephone ?? "").trim(),
  };
  const debut = String(body.debut ?? "").trim();
  const fin = String(body.fin ?? "").trim();

  if (!contact.client_nom) {
    return NextResponse.json(
      { ok: false, message: "Le nom du client est obligatoire." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!contact.client_adresse) {
    return NextResponse.json(
      { ok: false, message: "L’adresse est obligatoire." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!contact.client_email || !contact.client_email.includes("@")) {
    return NextResponse.json(
      { ok: false, message: "Un courriel valide est obligatoire." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!contact.client_telephone) {
    return NextResponse.json(
      { ok: false, message: "Le téléphone est obligatoire." },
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
    const baseRow: CommandeInsert = {
      ...contact,
      costume_id: first.costumeId,
      quantite_costumes: totalQty,
      date_debut: debut,
      date_fin: fin,
      statut: "brouillon",
    };

    const inserted = await insertCommande(supabase, baseRow);
    if (!inserted.id) {
      const code = classifySupabaseError(inserted.error?.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const warnings: string[] = [];
    if (inserted.contactSkipped) {
      warnings.push(
        "Coordonnées (adresse / courriel / téléphone) non enregistrées — exécutez docs/sql/commande-client-contact.sql.",
      );
    }

    const ligneRows = lines.map((l) => ({
      commande_id: inserted.id!,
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
        await supabase.from("commandes").delete().eq("id", inserted.id);
        const code = classifySupabaseError(lignesInsert.error.message);
        return NextResponse.json(
          { ok: false, message: messageForFailCode(code) },
          { status: 502, headers: NO_STORE },
        );
      }

      // Fallback: one commande per line (legacy schema)
      await supabase.from("commandes").delete().eq("id", inserted.id);
      const createdIds: string[] = [];
      let contactSkipped = inserted.contactSkipped;
      for (const line of lines) {
        const res = await insertCommande(supabase, {
          ...contact,
          costume_id: line.costumeId,
          quantite_costumes: line.quantite,
          date_debut: debut,
          date_fin: fin,
          statut: "brouillon",
        });
        if (!res.id) {
          for (const id of createdIds) {
            await supabase.from("commandes").delete().eq("id", id);
          }
          const code = classifySupabaseError(res.error?.message);
          return NextResponse.json(
            { ok: false, message: messageForFailCode(code) },
            { status: 502, headers: NO_STORE },
          );
        }
        contactSkipped = contactSkipped || res.contactSkipped;
        createdIds.push(res.id);
      }
      if (contactSkipped) {
        warnings.push(
          "Coordonnées (adresse / courriel / téléphone) non enregistrées — exécutez docs/sql/commande-client-contact.sql.",
        );
      }
      warnings.push(
        "Commande créée sans table lignes — une commande par costume. Exécutez docs/sql/commande-lignes.sql.",
      );
      return NextResponse.json(
        {
          ok: true,
          commande_ids: createdIds,
          primary_id: createdIds[0],
          lignesReady: false,
          warnings,
          warning: warnings[0],
        },
        { headers: NO_STORE },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        commande_ids: [inserted.id],
        primary_id: inserted.id,
        lignesReady: true,
        warnings,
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
