"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SafeImage } from "@/components/SafeImage";
import { Button, PageShell } from "@/components/ui";
import type { ManagerRole } from "@/lib/auth/manager";
import type { ReactNode } from "react";
import {
  COMMANDE_STATUT_LABELS,
  type CommandeStatut,
} from "@/types/database";

type LinePiece = {
  piece_id: string;
  nom: string;
  categorie: string | null;
  quantite_par_costume: number;
  quantite: number;
  notes: string | null;
  ordre_habillage: number | null;
};

type OrderLine = {
  costume_id: string;
  nom: string;
  photo_url?: string | null;
  quantite: number;
  prix_location: number;
  pieces?: LinePiece[];
};

type OrderDetail = {
  id: string;
  client_nom: string | null;
  client_adresse?: string | null;
  client_ville?: string | null;
  client_email?: string | null;
  client_telephone?: string | null;
  numero_demande?: string | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string;
};

function formatDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-CA", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Fiche commande: client, costumes, actions approuver / relance. */
export function AdminCommandeFicheClient({
  id,
  managerRole: _managerRole,
}: {
  id: string;
  managerRole: ManagerRole;
}) {
  const [commande, setCommande] = useState<OrderDetail | null>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNote, setActionNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setActionNote(null);
    try {
      const res = await fetch(`/api/admin/commandes/${id}`);
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        commande?: OrderDetail;
        lines?: OrderLine[];
      };
      if (!res.ok || !data.ok || !data.commande) {
        setError(data.message ?? "Commande introuvable.");
        setCommande(null);
        setLines([]);
        return;
      }
      setCommande(data.commande);
      setLines(data.lines ?? []);
    } catch {
      setError("Erreur réseau.");
      setCommande(null);
      setLines([]);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(action: "approuver" | "relance") {
    setActionBusy(true);
    setActionNote(null);
    try {
      const res = await fetch(`/api/admin/commandes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        mail?: { sent: boolean; reason?: string };
      };
      if (!res.ok || !data.ok) {
        setActionNote(data.message ?? "Action impossible.");
        return;
      }
      if (action === "relance" && data.mail && !data.mail.sent) {
        setActionNote(
          "Relance enregistrée — l’envoi de courriel n’est pas encore connecté.",
        );
      } else if (action === "approuver") {
        setActionNote("Demande approuvée.");
      } else {
        setActionNote("Relance traitée.");
      }
      await load();
    } catch {
      setActionNote("Erreur réseau.");
    } finally {
      setActionBusy(false);
    }
  }

  if (loading) {
    return (
      <PageShell title="Fiche commande" description="Chargement…">
        <p className="text-sm text-zinc-500">Chargement…</p>
      </PageShell>
    );
  }

  if (error || !commande) {
    return (
      <PageShell
        title="Fiche commande"
        actions={
          <Link href="/commandes" className="text-sm underline">
            ← Commandes
          </Link>
        }
      >
        <p className="text-sm text-red-600 dark:text-red-400">
          {error ?? "Commande introuvable."}
        </p>
      </PageShell>
    );
  }

  const statut =
    COMMANDE_STATUT_LABELS[(commande.statut as CommandeStatut) ?? "brouillon"] ??
    commande.statut;
  const ville = commande.client_ville?.trim();
  const titre =
    ville && commande.client_nom?.trim()
      ? `${commande.client_nom.trim()} — ${ville}`
      : commande.client_nom?.trim() || "Fiche commande";

  return (
    <PageShell
      title={titre}
      description="Détail client et pièces par costume."
      actions={
        <div className="flex flex-wrap gap-3">
          <Link href="/commandes" className="text-sm underline">
            ← Commandes
          </Link>
          <Button type="button" variant="secondary" onClick={() => window.print()}>
            Imprimer
          </Button>
        </div>
      }
    >
      {commande.statut === "en_attente" && _managerRole === "admin" ? (
        <ActionBanner variant="pending">
          <p className="text-sm text-zinc-800 dark:text-zinc-200">
            Cette demande est en attente d’approbation.
          </p>
          <Button
            type="button"
            disabled={actionBusy}
            onClick={() => void runAction("approuver")}
          >
            {actionBusy ? "Traitement…" : "Approuver"}
          </Button>
        </ActionBanner>
      ) : null}

      {commande.statut === "en_attente" && _managerRole === "gestionnaire" ? (
        <ActionBanner variant="muted">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Demande en attente — visible seulement pour l’administrateur.
          </p>
        </ActionBanner>
      ) : null}

      {commande.statut === "brouillon" ? (
        <ActionBanner variant="muted">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            Brouillon — la demande n’a pas été complétée. Vous pouvez envoyer une
            relance par courriel (lorsque le service sera connecté).
          </p>
          <Button
            type="button"
            variant="secondary"
            disabled={actionBusy || !commande.client_email?.trim()}
            onClick={() => void runAction("relance")}
          >
            {actionBusy ? "Traitement…" : "Renvoyer un email de relancement"}
          </Button>
        </ActionBanner>
      ) : null}

      {actionNote ? (
        <p className="mb-6 rounded-md bg-zinc-100 px-3 py-2 text-sm text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
          {actionNote}
        </p>
      ) : null}

      <section className="mb-8 space-y-2 border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Client
        </h2>
        <dl className="grid gap-1 text-sm text-zinc-700 dark:text-zinc-300 sm:grid-cols-2">
          <div>
            <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
              Nom :{" "}
            </dt>
            <dd className="inline">{commande.client_nom?.trim() || "—"}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
              Ville :{" "}
            </dt>
            <dd className="inline">{ville || "—"}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
              Statut :{" "}
            </dt>
            <dd className="inline">{statut}</dd>
          </div>
          {commande.numero_demande ? (
            <div>
              <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
                Nº demande :{" "}
              </dt>
              <dd className="inline">{commande.numero_demande}</dd>
            </div>
          ) : null}
          <div className="sm:col-span-2">
            <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
              Adresse :{" "}
            </dt>
            <dd className="inline whitespace-pre-wrap">
              {commande.client_adresse?.trim() || "—"}
            </dd>
          </div>
          <div>
            <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
              Courriel :{" "}
            </dt>
            <dd className="inline">{commande.client_email?.trim() || "—"}</dd>
          </div>
          <div>
            <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
              Téléphone :{" "}
            </dt>
            <dd className="inline">
              {commande.client_telephone?.trim() || "—"}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="inline font-medium text-zinc-900 dark:text-zinc-50">
              Location :{" "}
            </dt>
            <dd className="inline">
              {formatDay(commande.date_debut)} → {formatDay(commande.date_fin)}
            </dd>
          </div>
        </dl>
      </section>

      <section className="space-y-8">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Costumes et pièces
        </h2>
        {!lines.length ? (
          <p className="text-sm text-zinc-500">Aucun costume sur cette commande.</p>
        ) : (
          lines.map((line) => (
            <article
              key={`${line.costume_id}-${line.nom}`}
              className="border-b border-zinc-200 pb-8 last:border-0 dark:border-zinc-800"
            >
              <div className="mb-4 flex items-start gap-4">
                <SafeImage
                  src={line.photo_url}
                  alt=""
                  className="h-20 w-20 shrink-0 rounded object-cover"
                  fallback={
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded bg-zinc-100 text-xs text-zinc-400 dark:bg-zinc-900">
                      Photo
                    </div>
                  }
                />
                <div>
                  <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                    {line.nom}
                  </h3>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Quantité : {line.quantite}
                    {line.prix_location
                      ? ` · ${line.prix_location}$ / unité`
                      : null}
                  </p>
                </div>
              </div>

              {!(line.pieces && line.pieces.length) ? (
                <p className="text-sm text-zinc-500">
                  Aucune pièce liée à ce costume.
                </p>
              ) : (
                <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
                      <tr>
                        <th className="px-3 py-2 font-medium">Pièce</th>
                        <th className="px-3 py-2 font-medium">Catégorie</th>
                        <th className="px-3 py-2 font-medium">Par costume</th>
                        <th className="px-3 py-2 font-medium">Total</th>
                        <th className="px-3 py-2 font-medium">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {line.pieces.map((p) => (
                        <tr key={p.piece_id}>
                          <td className="px-3 py-2 font-medium text-zinc-900 dark:text-zinc-50">
                            {p.nom}
                          </td>
                          <td className="px-3 py-2 text-zinc-500">
                            {p.categorie ?? "—"}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {p.quantite_par_costume}
                          </td>
                          <td className="px-3 py-2 tabular-nums font-medium">
                            {p.quantite}
                          </td>
                          <td className="px-3 py-2 text-zinc-500">
                            {p.notes?.trim() || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          ))
        )}
      </section>
    </PageShell>
  );
}

function ActionBanner({
  variant,
  children,
}: {
  variant: "pending" | "muted";
  children: ReactNode;
}) {
  const base =
    "mb-6 flex flex-col gap-3 rounded-md border px-4 py-3 sm:flex-row sm:items-center sm:justify-between";
  const styles =
    variant === "pending"
      ? "border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/50"
      : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50";
  return <div className={`${base} ${styles}`}>{children}</div>;
}