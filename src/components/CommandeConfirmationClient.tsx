"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, PageShell } from "@/components/ui";
import { formatPrix } from "@/lib/costume-size";
import { CONFIRMATION_STORAGE_KEY } from "@/components/CommandePanierClient";

type Summary = {
  numero: string;
  debut?: string;
  fin?: string;
  client_nom?: string;
  total?: number;
  lignes?: Array<{
    nom: string;
    quantite: number;
    prix_location: number;
    total: number;
  }>;
};

export function CommandeConfirmationClient() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CONFIRMATION_STORAGE_KEY);
      if (raw) setSummary(JSON.parse(raw) as Summary);
    } catch {
      setSummary(null);
    } finally {
      setReady(true);
    }
  }, []);

  if (!ready) {
    return (
      <PageShell title="Demande">
        <p className="text-sm text-zinc-500">Chargement…</p>
      </PageShell>
    );
  }

  if (!summary?.numero) {
    return (
      <PageShell title="Demande">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Aucune demande à afficher dans cette session.
        </p>
        <Link href="/commande" className="mt-4 inline-block">
          <Button type="button" variant="secondary">
            Catalogue
          </Button>
        </Link>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Demande envoyée"
      description="Un gestionnaire vous répondra par courriel."
    >
      <div className="max-w-xl space-y-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Numéro de demande</p>
        <p className="text-2xl font-semibold tracking-tight">{summary.numero}</p>
        <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          Votre demande est en attente. Elle n’est pas une réservation confirmée.
          Un gestionnaire vérifiera les disponibilités et vous répondra par
          courriel. Aucun paiement n’est demandé sur le site.
        </p>
        {summary.debut && summary.fin ? (
          <p className="text-sm">
            Période : {summary.debut} → {summary.fin}
          </p>
        ) : null}
        {summary.client_nom ? (
          <p className="text-sm">Nom : {summary.client_nom}</p>
        ) : null}
        <ul className="divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
          {(summary.lignes ?? []).map((line) => (
            <li key={line.nom} className="flex justify-between gap-3 py-2">
              <span>
                {line.nom} × {line.quantite}
              </span>
              <span>{formatPrix(line.total)}</span>
            </li>
          ))}
        </ul>
        {summary.total != null ? (
          <p className="text-base font-semibold">Total : {formatPrix(summary.total)}</p>
        ) : null}
        <Link href="/commande">
          <Button type="button">Retour au catalogue</Button>
        </Link>
      </div>
    </PageShell>
  );
}
