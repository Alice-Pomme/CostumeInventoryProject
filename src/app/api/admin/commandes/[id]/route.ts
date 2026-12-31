import { NextResponse } from "next/server";
import { requireManagerOrResponse } from "@/lib/auth/manager";
import { employePeutVoirCommande } from "@/lib/commande-manager-views";
import { demandeNumeroFromId } from "@/lib/demande-numero";
import {
  notifyDemandeApprouvee,
  notifyDemandeRefusee,
  notifyDemandeRelance,
} from "@/lib/mail-hooks";
import { loadCostumeLabels } from "@/lib/admin-costume-labels";
import {
  loadPiecesForCostumeQtys,
  samplePiecesForCostume,
  type OrderLinePiece,
} from "@/lib/admin-order-line-pieces";
import { resolveOrderMemberIds } from "@/lib/admin-order-resolve";
import { isMissingColumnError } from "@/lib/costume-columns";
import { coverFromPhotos, photoUrlsFromRow } from "@/lib/costume-photos";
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

function isLignesMissingError(message: string | null | undefined): boolean {
  if (!message) return false;
  const msg = message.toLowerCase();
  return (
    isMissingColumnError(message) ||
    msg.includes("commande_lignes") ||
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find")
  );
}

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
    const { SAMPLE_COMMANDES, SAMPLE_COSTUMES } = await import(
      "@/lib/commande-sample"
    );
    const cmd = SAMPLE_COMMANDES.find((c) => c.id === id);
    if (!cmd) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }
    const byId = new Map(SAMPLE_COSTUMES.map((c) => [c.id, c]));
    return NextResponse.json(
      {
        ok: true,
        sample: true,
        commande: {
          id: cmd.id,
          client_nom: cmd.client_nom,
          client_adresse: cmd.client_adresse ?? null,
          client_email: cmd.client_email ?? null,
          client_telephone: cmd.client_telephone ?? null,
          date_debut: cmd.date_debut,
          date_fin: cmd.date_fin,
          statut: cmd.statut,
        },
        lines: cmd.lines.map((l) => {
          const costume = byId.get(
            l.costume_id as (typeof SAMPLE_COSTUMES)[number]["id"],
          );
          return {
            costume_id: l.costume_id,
            nom: l.nom || costume?.nom || "Costume",
            photo_url: costume?.photo_url ?? null,
            quantite: l.quantite,
            prix_location: l.prix_location,
            pieces: samplePiecesForCostume(l.costume_id, l.quantite),
          };
        }),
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
    if (
      identity.role === "gestionnaire" &&
      !employePeutVoirCommande(primary.statut)
    ) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

    const qtyByCostume = new Map<string, number>();
    const embeddedById = new Map<string, Record<string, unknown>>();
    let usedLignes = false;

    const lignesJoined = await supabase
      .from("commande_lignes")
      .select(
        "commande_id, costume_id, quantite, costumes(id, nom, photo_url, photo_urls, prix_location)",
      )
      .in("commande_id", memberIds);

    if (!lignesJoined.error && (lignesJoined.data?.length ?? 0) > 0) {
      usedLignes = true;
      for (const l of lignesJoined.data ?? []) {
        const costumeId = String(l.costume_id ?? "").trim();
        if (!costumeId) continue;
        qtyByCostume.set(
          costumeId,
          (qtyByCostume.get(costumeId) ?? 0) + Number(l.quantite ?? 0),
        );
        const embedded = l.costumes as
          | Record<string, unknown>
          | Record<string, unknown>[]
          | null
          | undefined;
        const row = Array.isArray(embedded) ? embedded[0] : embedded;
        if (row && typeof row === "object") embeddedById.set(costumeId, row);
      }
    } else if (lignesJoined.error && isLignesMissingError(lignesJoined.error.message)) {
      const plain = await supabase
        .from("commande_lignes")
        .select("commande_id, costume_id, quantite")
        .in("commande_id", memberIds);
      if (!plain.error && (plain.data?.length ?? 0) > 0) {
        usedLignes = true;
        for (const l of plain.data ?? []) {
          const costumeId = String(l.costume_id ?? "").trim();
          if (!costumeId) continue;
          qtyByCostume.set(
            costumeId,
            (qtyByCostume.get(costumeId) ?? 0) + Number(l.quantite ?? 0),
          );
        }
      } else if (plain.error && !isLignesMissingError(plain.error.message)) {
        const code = classifySupabaseError(plain.error.message);
        return NextResponse.json(
          { ok: false, message: messageForFailCode(code) },
          { status: 502, headers: NO_STORE },
        );
      }
    } else if (lignesJoined.error) {
      const code = classifySupabaseError(lignesJoined.error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    if (!usedLignes) {
      for (const row of resolved.rows) {
        if (!memberIds.includes(row.id)) continue;
        const costumeId = String(row.costume_id ?? "").trim();
        if (!costumeId) continue;
        qtyByCostume.set(
          costumeId,
          (qtyByCostume.get(costumeId) ?? 0) +
            Math.max(0, Number(row.quantite_costumes ?? 0)),
        );
      }
    }

    const labels = await loadCostumeLabels(supabase, [...qtyByCostume.keys()]);

    // Prefer embed noms/photos when the resilient select missed a row.
    for (const [costumeId, row] of embeddedById) {
      if (labels.has(costumeId)) continue;
      const nom =
        typeof row.nom === "string" && row.nom.trim()
          ? row.nom.trim()
          : "Costume";
      const urls = photoUrlsFromRow(row);
      const coverRaw =
        typeof row.photo_url === "string" ? row.photo_url.trim() : null;
      labels.set(costumeId, {
        id: costumeId,
        nom,
        photo_url: coverFromPhotos(urls, coverRaw),
        prix_location: prixFromRow(row.prix_location),
      });
    }

    let piecesByCostume = new Map<string, OrderLinePiece[]>();
    try {
      piecesByCostume = await loadPiecesForCostumeQtys(supabase, qtyByCostume);
    } catch {
      piecesByCostume = new Map();
    }

    const lines = [...qtyByCostume.entries()]
      .map(([costume_id, quantite]) => {
        const c = labels.get(costume_id);
        return {
          costume_id,
          nom: c?.nom?.trim() || "Costume",
          photo_url: c?.photo_url ?? null,
          quantite,
          prix_location: c?.prix_location ?? 225,
          pieces: piecesByCostume.get(costume_id) ?? [],
        };
      })
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

    return NextResponse.json(
      {
        ok: true,
        commande: {
          id: primary.id,
          client_nom: primary.client_nom,
          client_adresse: primary.client_adresse ?? null,
          client_ville: primary.client_ville ?? null,
          client_email: primary.client_email ?? null,
          client_telephone: primary.client_telephone ?? null,
          numero_demande:
            "numero_demande" in primary &&
            primary.numero_demande != null &&
            String(primary.numero_demande).trim()
              ? String(primary.numero_demande)
              : demandeNumeroFromId(
                  primary.id,
                  "created_at" in primary &&
                    typeof primary.created_at === "string"
                    ? primary.created_at
                    : null,
                ),
          date_debut: primary.date_debut,
          date_fin: primary.date_fin,
          statut: primary.statut,
        },
        member_ids: memberIds,
        lines,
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

export async function PATCH(request: Request, context: Ctx) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  const { id } = await context.params;

  let body: { action?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Requête invalide." },
      { status: 400, headers: NO_STORE },
    );
  }

  const action = String(body.action ?? "").trim();
  if (action !== "approuver" && action !== "relance") {
    return NextResponse.json(
      { ok: false, message: "Action non reconnue." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      {
        ok: true,
        sample: true,
        mail: { sent: false, reason: "mail_not_connected" },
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

    const primary =
      resolved.rows.find((r) => r.id === id) ??
      resolved.rows.find((r) => resolved.memberIds.includes(r.id));
    if (!primary) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

  if (
    identity.role === "gestionnaire" &&
    !employePeutVoirCommande(primary.statut) &&
    action !== "approuver"
  ) {
    return NextResponse.json(
      { ok: false, message: "Commande introuvable." },
      { status: 404, headers: NO_STORE },
    );
  }

    const memberIds = resolved.memberIds;
    const email = String(primary.client_email ?? "").trim();
    const numero =
      "numero_demande" in primary &&
      primary.numero_demande != null &&
      String(primary.numero_demande).trim()
        ? String(primary.numero_demande)
        : demandeNumeroFromId(
            primary.id,
            "created_at" in primary &&
              typeof primary.created_at === "string"
              ? primary.created_at
              : null,
          );

    if (action === "approuver") {
      if (identity.role !== "admin") {
        return NextResponse.json(
          { ok: false, message: "Seul l’administrateur peut approuver une demande." },
          { status: 403, headers: NO_STORE },
        );
      }
      if (primary.statut !== "en_attente") {
        return NextResponse.json(
          { ok: false, message: "Seules les demandes en attente peuvent être approuvées." },
          { status: 400, headers: NO_STORE },
        );
      }
      const { error } = await supabase
        .from("commandes")
        .update({ statut: "confirmee" })
        .in("id", memberIds);
      if (error) {
        const code = classifySupabaseError(error.message);
        return NextResponse.json(
          { ok: false, message: messageForFailCode(code) },
          { status: 502, headers: NO_STORE },
        );
      }
      let mail = { sent: false as const, reason: "mail_not_connected" as const };
      if (email) {
        const res = await notifyDemandeApprouvee({ numero, email });
        mail = res;
      }
      return NextResponse.json({ ok: true, statut: "confirmee", mail }, { headers: NO_STORE });
    }

    if (primary.statut !== "brouillon") {
      return NextResponse.json(
        { ok: false, message: "La relance s’applique aux brouillons seulement." },
        { status: 400, headers: NO_STORE },
      );
    }
    if (!email) {
      return NextResponse.json(
        { ok: false, message: "Aucun courriel client pour la relance." },
        { status: 400, headers: NO_STORE },
      );
    }
    const mail = await notifyDemandeRelance({ numero, email });
    return NextResponse.json({ ok: true, mail }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur admin.";
    const code = classifySupabaseError(message);
    return NextResponse.json(
      { ok: false, message: messageForFailCode(code) },
      { status: 502, headers: NO_STORE },
    );
  }
}

export async function DELETE(request: Request, context: Ctx) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  if (identity.role !== "admin") {
    return NextResponse.json(
      {
        ok: false,
        message: "Seul l’administrateur peut supprimer une commande.",
      },
      { status: 403, headers: NO_STORE },
    );
  }

  const { id } = await context.params;

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      {
        ok: true,
        sample: true,
        mail: { sent: false, reason: "mail_not_connected" },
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

    const primary =
      resolved.rows.find((r) => r.id === id) ??
      resolved.rows.find((r) => resolved.memberIds.includes(r.id));
    if (!primary) {
      return NextResponse.json(
        { ok: false, message: "Commande introuvable." },
        { status: 404, headers: NO_STORE },
      );
    }

    const memberIds = resolved.memberIds;
    const email = String(primary.client_email ?? "").trim();
    const numero =
      "numero_demande" in primary &&
      primary.numero_demande != null &&
      String(primary.numero_demande).trim()
        ? String(primary.numero_demande)
        : demandeNumeroFromId(
            primary.id,
            "created_at" in primary &&
              typeof primary.created_at === "string"
              ? primary.created_at
              : null,
          );

    const lignesDel = await supabase
      .from("commande_lignes")
      .delete()
      .in("commande_id", memberIds);
    if (
      lignesDel.error &&
      !isLignesMissingError(lignesDel.error.message)
    ) {
      const code = classifySupabaseError(lignesDel.error.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    const { error: deleteError } = await supabase
      .from("commandes")
      .delete()
      .in("id", memberIds);
    if (deleteError) {
      const code = classifySupabaseError(deleteError.message);
      return NextResponse.json(
        { ok: false, message: messageForFailCode(code) },
        { status: 502, headers: NO_STORE },
      );
    }

    let mail = { sent: false as const, reason: "mail_not_connected" as const };
    if (email) {
      mail = await notifyDemandeRefusee({ numero, email });
    }

    return NextResponse.json({ ok: true, mail }, { headers: NO_STORE });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur admin.";
    const code = classifySupabaseError(message);
    return NextResponse.json(
      { ok: false, message: messageForFailCode(code) },
      { status: 502, headers: NO_STORE },
    );
  }
}
