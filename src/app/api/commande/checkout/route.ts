import { NextResponse } from "next/server";
import {
  reservedByCostumeForDates,
  stockFromTotals,
} from "@/lib/costume-availability";
import {
  shouldRetryInsertWithoutClientVille,
  shouldRetryInsertWithoutContactFields,
} from "@/lib/commande-insert-fallback";
import { isMissingColumnError } from "@/lib/costume-columns";
import { prixFromRow } from "@/lib/costume-size";
import { demandeNumeroFromId } from "@/lib/demande-numero";
import { notifyDemandeRecue } from "@/lib/mail-hooks";
import { isIsoDate } from "@/lib/rental-dates";
import {
  allowCheckoutSend,
  clientIp,
  honeypotFilled,
} from "@/lib/request-guard";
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
  client_ville: string;
  client_email: string;
  client_telephone: string;
};

type CommandeInsert = ClientContact & {
  costume_id: string;
  quantite_costumes: number;
  date_debut: string;
  date_fin: string;
  statut: string;
  numero_demande?: string;
};

type SummaryLine = {
  costumeId: string;
  nom: string;
  quantite: number;
  prix_location: number;
  total: number;
};

async function insertCommande(
  supabase: ReturnType<typeof createServiceClient>,
  row: CommandeInsert,
): Promise<{
  id: string | null;
  created_at: string | null;
  error: { message: string } | null;
  contactSkipped: boolean;
  numeroSkipped: boolean;
}> {
  const full = await supabase
    .from("commandes")
    .insert(row)
    .select("id, created_at")
    .single();
  if (!full.error && full.data) {
    return {
      id: full.data.id,
      created_at: full.data.created_at,
      error: null,
      contactSkipped: false,
      numeroSkipped: false,
    };
  }

  const firstError = full.error?.message ?? null;

  if (shouldRetryInsertWithoutClientVille(firstError)) {
    const { client_ville: _ville, ...withoutVille } = row;
    const sansVille = await supabase
      .from("commandes")
      .insert(withoutVille)
      .select("id, created_at")
      .single();
    if (!sansVille.error && sansVille.data) {
      return {
        id: sansVille.data.id,
        created_at: sansVille.data.created_at,
        error: null,
        contactSkipped: false,
        numeroSkipped: false,
      };
    }
    if (!shouldRetryInsertWithoutContactFields(sansVille.error?.message)) {
      return {
        id: null,
        created_at: null,
        error: sansVille.error ?? full.error,
        contactSkipped: false,
        numeroSkipped: false,
      };
    }
  } else if (!shouldRetryInsertWithoutContactFields(firstError)) {
    return {
      id: null,
      created_at: null,
      error: full.error,
      contactSkipped: false,
      numeroSkipped: false,
    };
  }

  const {
    client_adresse: _a,
    client_ville: _v,
    client_email: _e,
    client_telephone: _t,
    numero_demande: _n,
    ...legacy
  } = row;
  const legacyInsert = await supabase
    .from("commandes")
    .insert(legacy)
    .select("id, created_at")
    .single();
  if (!legacyInsert.error && legacyInsert.data) {
    return {
      id: legacyInsert.data.id,
      created_at: legacyInsert.data.created_at,
      error: null,
      contactSkipped: true,
      numeroSkipped: true,
    };
  }
  return {
    id: null,
    created_at: null,
    error: legacyInsert.error ?? full.error,
    contactSkipped: true,
    numeroSkipped: true,
  };
}

export async function POST(request: Request) {
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { ok: false, message: messageForFailCode("not_configured") },
      { status: 503, headers: NO_STORE },
    );
  }

  let body: {
    client_nom?: unknown;
    client_adresse?: unknown;
    client_ville?: unknown;
    client_email?: unknown;
    client_telephone?: unknown;
    site_web?: unknown;
    debut?: unknown;
    fin?: unknown;
    lines?: unknown;
    prix?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Requête invalide." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (honeypotFilled(body.site_web)) {
    return NextResponse.json(
      { ok: false, message: "La demande n’a pas pu être envoyée." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (!allowCheckoutSend(clientIp(request))) {
    return NextResponse.json(
      { ok: false, message: "Trop de demandes. Réessayez plus tard." },
      { status: 429, headers: NO_STORE },
    );
  }

  const contact: ClientContact = {
    client_nom: String(body.client_nom ?? "").trim(),
    client_adresse: String(body.client_adresse ?? "").trim(),
    client_ville: String(body.client_ville ?? "").trim(),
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
  if (!contact.client_ville) {
    return NextResponse.json(
      { ok: false, message: "La ville est obligatoire." },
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
    const priced = await supabase
      .from("costumes")
      .select("id, nom, nombre, prix_location")
      .in("id", ids);
    const costumesRes = priced.error && isMissingColumnError(priced.error.message)
      ? await supabase.from("costumes").select("id, nom, nombre").in("id", ids)
      : priced;
    if (costumesRes.error) {
      const code = classifySupabaseError(costumesRes.error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }
    const costumes = costumesRes.data ?? [];
    if (costumes.length !== ids.length) {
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
    const byId = new Map(costumes.map((c) => [c.id, c]));
    const summary: SummaryLine[] = [];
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
      const prix = prixFromRow(
        "prix_location" in c ? (c as { prix_location?: unknown }).prix_location : undefined,
      );
      summary.push({
        costumeId: line.costumeId,
        nom: String(c.nom ?? ""),
        quantite: line.quantite,
        prix_location: prix,
        total: prix * line.quantite,
      });
    }

    const first = lines[0];
    const totalQty = lines.reduce((s, l) => s + l.quantite, 0);
    const draftNumero = demandeNumeroFromId(crypto.randomUUID());
    const baseRow: CommandeInsert = {
      ...contact,
      costume_id: first.costumeId,
      quantite_costumes: totalQty,
      date_debut: debut,
      date_fin: fin,
      statut: "en_attente",
      numero_demande: draftNumero,
    };

    const inserted = await insertCommande(supabase, baseRow);
    if (!inserted.id) {
      const code = classifySupabaseError(inserted.error?.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const numero = inserted.numeroSkipped
      ? demandeNumeroFromId(inserted.id, inserted.created_at)
      : demandeNumeroFromId(inserted.id, inserted.created_at);
    if (!inserted.numeroSkipped) {
      await supabase
        .from("commandes")
        .update({ numero_demande: numero })
        .eq("id", inserted.id);
    }

    const warnings: string[] = [];
    if (inserted.contactSkipped) {
      warnings.push(
        "Coordonnées (adresse / courriel / téléphone) non enregistrées — exécutez docs/sql/catalogue-access.sql.",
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

    const grandTotal = summary.reduce((s, l) => s + l.total, 0);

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
          statut: "en_attente",
          numero_demande: demandeNumeroFromId(crypto.randomUUID()),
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
          "Coordonnées (adresse / courriel / téléphone) non enregistrées — exécutez docs/sql/catalogue-access.sql.",
        );
      }
      warnings.push(
        "Demande créée sans table lignes — une demande par costume. Exécutez docs/sql/catalogue-access.sql.",
      );
      const primary = createdIds[0];
      const fallbackNumero = demandeNumeroFromId(primary);
      await notifyDemandeRecue({
        numero: fallbackNumero,
        email: contact.client_email,
      });
      return NextResponse.json(
        {
          ok: true,
          numero: fallbackNumero,
          statut: "en_attente",
          debut,
          fin,
          client_nom: contact.client_nom,
          lignes: summary,
          total: grandTotal,
          commande_ids: createdIds,
          warnings,
        },
        { headers: NO_STORE },
      );
    }

    await notifyDemandeRecue({
      numero,
      email: contact.client_email,
    });

    return NextResponse.json(
      {
        ok: true,
        numero,
        statut: "en_attente",
        debut,
        fin,
        client_nom: contact.client_nom,
        lignes: summary,
        total: grandTotal,
        commande_ids: [inserted.id],
        warnings,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Échec de la demande.";
    const code = classifySupabaseError(message);
    return NextResponse.json(
      { ok: false, message: messageForFailCode(code) },
      { status: 502, headers: NO_STORE },
    );
  }
}
