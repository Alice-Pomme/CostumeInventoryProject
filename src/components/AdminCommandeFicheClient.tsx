"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { formatPrix } from "@/lib/costume-size";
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
  managerRole,
}: {
  id: string;
  managerRole: ManagerRole;
}) {
  const router = useRouter();
  const deleteDialogTitleId = useId();
  const [commande, setCommande] = useState<OrderDetail | null>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNote, setActionNote] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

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

  async function confirmDelete() {
    setDeleteBusy(true);
    setActionNote(null);
    try {
      const res = await fetch(`/api/admin/commandes/${id}`, { method: "DELETE" });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        mail?: { sent: boolean; reason?: string };
      };
      if (!res.ok || !data.ok) {
        setActionNote(data.message ?? "Suppression impossible.");
        setDeleteOpen(false);
        return;
      }
      setDeleteOpen(false);
      router.push("/commandes");
      router.refresh();
    } catch {
      setActionNote("Erreur réseau.");
      setDeleteOpen(false);
    } finally {
      setDeleteBusy(false);
    }
  }

  const montantTotal = useMemo(
    () =>
      lines.reduce(
        (sum, line) => sum + line.quantite * (line.prix_location ?? 0),
        0,
      ),
    [lines],
  );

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
  const titre = commande.client_nom?.trim() || "Fiche commande";
  const deleteButtonClass =
    "border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40";

  return (
    <PageShell
      title={titre}
      description="Détail de la commande."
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
      {commande.statut === "en_attente" && managerRole === "admin" ? (
        <ActionBanner variant="pending">
          <p className="text-sm text-zinc-800 dark:text-zinc-200">
            Cette demande est en attente d’approbation.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={actionBusy}
              onClick={() => void runAction("approuver")}
            >
              {actionBusy ? "Traitement…" : "Approuver"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className={deleteButtonClass}
              disabled={deleteBusy}
              onClick={() => setDeleteOpen(true)}
            >
              Supprimer la commande
            </Button>
          </div>
        </ActionBanner>
      ) : null}

      {commande.statut === "en_attente" && managerRole === "gestionnaire" ? (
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

      {managerRole === "admin" && commande.statut !== "en_attente" ? (
        <div className="mb-6 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            className={deleteButtonClass}
            disabled={deleteBusy}
            onClick={() => setDeleteOpen(true)}
          >
            Supprimer la commande
          </Button>
        </div>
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
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <p className="text-sm text-zinc-700 dark:text-zinc-300">
            <span className="font-medium text-zinc-900 dark:text-zinc-50">
              Ville :{" "}
            </span>
            {ville || "—"}
          </p>
          <p className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
            {formatPrix(montantTotal)}
          </p>
        </div>
      </section>

      <section className="space-y-8">
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Costumes
        </h2>
        {!lines.length ? (
          <p className="text-sm text-zinc-500">Aucun costume sur cette commande.</p>
        ) : (
          lines.map((line) => (
            <CostumeLineCard key={`${line.costume_id}-${line.nom}`} line={line} />
          ))
        )}
      </section>

      {deleteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal
          aria-labelledby={deleteDialogTitleId}
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleteBusy) setDeleteOpen(false);
          }}
        >
          <div className="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-lg dark:bg-zinc-950">
            <h2
              id={deleteDialogTitleId}
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
            >
              Supprimer la commande
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Cette action est irréversible. Un courriel sera envoyé au client pour
              l’informer que sa commande a été supprimée ou refusée.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={deleteBusy}
                onClick={() => setDeleteOpen(false)}
              >
                Annuler
              </Button>
              <Button
                type="button"
                disabled={deleteBusy}
                onClick={() => void confirmDelete()}
              >
                {deleteBusy ? "Suppression…" : "Confirmer la suppression"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </PageShell>
  );
}

function CostumeLineCard({ line }: { line: OrderLine }) {
  const [piecesOpen, setPiecesOpen] = useState(false);
  const hasPieces = Boolean(line.pieces && line.pieces.length);

  return (
    <article className="border-b border-zinc-200 pb-8 last:border-0 dark:border-zinc-800">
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
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            {line.nom}
          </h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Quantité : {line.quantite}
            {line.prix_location ? ` · ${formatPrix(line.prix_location)} / unité` : null}
          </p>
        </div>
      </div>

      {!hasPieces ? (
        <p className="text-sm text-zinc-500">Aucune pièce liée à ce costume.</p>
      ) : (
        <>
          <button
            type="button"
            onClick={() => setPiecesOpen((o) => !o)}
            className="mb-2 flex items-center gap-1.5 text-sm font-medium text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100"
            aria-expanded={piecesOpen}
          >
            <ChevronDown
              className={`h-4 w-4 shrink-0 transition-transform ${piecesOpen ? "rotate-180" : ""}`}
            />
            Pièces
          </button>
          {piecesOpen ? (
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
                  {line.pieces!.map((p) => (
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
          ) : null}
        </>
      )}
    </article>
  );
}

function ChevronDown({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden
    >
      <path
        fillRule="evenodd"
        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
        clipRule="evenodd"
      />
    </svg>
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