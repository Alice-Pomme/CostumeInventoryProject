"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Printer } from "lucide-react";
import {
  AdminOrderPrintSheet,
  type AdminPrintOrder,
} from "@/components/AdminOrderPrintSheet";
import { SafeImage } from "@/components/SafeImage";
import { Button, PageShell } from "@/components/ui";
import {
  eachDateInclusive,
  isRentalCalendarDay,
} from "@/lib/rental-dates";
import {
  COMMANDE_STATUTS_RESERVANT,
  COMMANDE_STATUT_LABELS,
  type CommandeStatut,
} from "@/types/database";

type OrderSummary = {
  id: string;
  client_nom: string | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string;
  costume_count: number;
};

type OrderLine = {
  costume_id: string;
  nom: string;
  photo_url?: string | null;
  quantite: number;
  prix_location: number;
};

type PieceAgg = {
  piece_id: string;
  nom: string;
  categorie: string | null;
  quantite: number;
};

function monthLabel(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString("fr-CA", {
    month: "long",
    year: "numeric",
  });
}

function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Admin prototype: calendar + orders + pièces totales + print. */
export function AdminCommandesClient() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailOrder, setDetailOrder] = useState<AdminPrintOrder | null>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [pieces, setPieces] = useState<PieceAgg[] | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [printBusy, setPrintBusy] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/overview");
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        commandes?: OrderSummary[];
        warnings?: string[];
      };
      if (!res.ok || !data.ok) {
        setError(data.message ?? "Impossible de charger l’admin.");
        return;
      }
      setOrders(data.commandes ?? []);
      setWarnings(data.warnings ?? []);
    } catch {
      setError("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }, []);

  /** Paint red from each order’s début→fin only — never post-rental hold. */
  const reserved = useMemo(() => {
    const set = new Set<string>();
    for (const o of orders) {
      if (
        !COMMANDE_STATUTS_RESERVANT.includes(
          o.statut as (typeof COMMANDE_STATUTS_RESERVANT)[number],
        )
      ) {
        continue;
      }
      if (!o.date_debut || !o.date_fin) continue;
      for (const d of eachDateInclusive(o.date_debut, o.date_fin)) {
        if (isRentalCalendarDay(d, o.date_debut, o.date_fin)) set.add(d);
      }
    }
    return set;
  }, [orders]);

  useEffect(() => {
    void load();
  }, [load]);

  async function fetchPieces(id: string): Promise<PieceAgg[]> {
    const res = await fetch(`/api/admin/commandes/${id}/pieces`);
    const data = (await res.json()) as {
      ok: boolean;
      pieces?: PieceAgg[];
      message?: string;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.message ?? "Pièces indisponibles.");
    }
    return data.pieces ?? [];
  }

  async function openOrder(id: string) {
    setSelectedId(id);
    setPieces(null);
    setDetailOrder(null);
    setShowPrintPreview(false);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/admin/commandes/${id}`);
      const data = (await res.json()) as {
        ok: boolean;
        commande?: AdminPrintOrder;
        lines?: OrderLine[];
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.message ?? "Détail indisponible.");
        setLines([]);
        return;
      }
      setDetailOrder(
        data.commande ?? {
          id,
          client_nom: orders.find((o) => o.id === id)?.client_nom ?? null,
          date_debut: orders.find((o) => o.id === id)?.date_debut ?? null,
          date_fin: orders.find((o) => o.id === id)?.date_fin ?? null,
          statut: orders.find((o) => o.id === id)?.statut ?? "brouillon",
        },
      );
      setLines(data.lines ?? []);
    } catch {
      setError("Erreur réseau.");
      setLines([]);
    } finally {
      setDetailLoading(false);
    }
  }

  async function loadPieces() {
    if (!selectedId) return;
    setDetailLoading(true);
    try {
      const next = await fetchPieces(selectedId);
      setPieces(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur réseau.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function printOrder() {
    if (!selectedId || !detailOrder) return;
    setPrintBusy(true);
    setError(null);
    try {
      let nextPieces = pieces;
      if (!nextPieces) {
        nextPieces = await fetchPieces(selectedId);
        setPieces(nextPieces);
      }
      setShowPrintPreview(true);
      // Let React paint the print sheet before opening the dialog.
      await new Promise((r) => setTimeout(r, 80));
      window.print();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impression impossible.");
    } finally {
      setPrintBusy(false);
    }
  }

  const cells = useMemo(() => {
    const firstDow = new Date(year, month, 1).getDay(); // 0 Sun
    // Monday-first
    const offset = (firstDow + 6) % 7;
    const dim = daysInMonth(year, month);
    const slots: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < offset; i++) slots.push({ day: null, iso: null });
    for (let d = 1; d <= dim; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      slots.push({ day: d, iso });
    }
    while (slots.length % 7 !== 0) slots.push({ day: null, iso: null });
    return slots;
  }, [year, month]);

  function shiftMonth(delta: number) {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  }

  const selected = orders.find((o) => o.id === selectedId) ?? null;
  const printOrderData = detailOrder;

  return (
    <PageShell
      title="Admin — réservations"
      description="Prototype visible à tous les utilisateurs connectés. Calendrier des dates réservées et suivi des commandes."
      actions={
        <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-950 dark:bg-amber-950 dark:text-amber-100 print:hidden">
          Admin (prototype)
        </span>
      }
    >
      <div className="print:hidden">
        {warnings.map((w) => (
          <p
            key={w}
            className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
          >
            {w}
          </p>
        ))}
        {error ? (
          <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-100">
            {error}
          </p>
        ) : null}

        <section className="mb-10">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold capitalize text-zinc-900 dark:text-zinc-50">
              {monthLabel(year, month)}
            </h2>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="secondary"
                className="h-8 w-8 p-0"
                onClick={() => shiftMonth(-1)}
                aria-label="Mois précédent"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-8 w-8 p-0"
                onClick={() => shiftMonth(1)}
                aria-label="Mois suivant"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs text-zinc-500">
            {["lun", "mar", "mer", "jeu", "ven", "sam", "dim"].map((d) => (
              <div key={d} className="py-1 font-medium uppercase">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell, i) => {
              if (!cell.day || !cell.iso) {
                return <div key={`e-${i}`} className="aspect-square" />;
              }
              const isReserved = reserved.has(cell.iso);
              return (
                <div
                  key={cell.iso}
                  title={isReserved ? "Réservé" : undefined}
                  className={`flex aspect-square items-center justify-center rounded-md text-sm font-medium ${
                    isReserved
                      ? "bg-red-600 text-white"
                      : "bg-zinc-100 text-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
                  }`}
                >
                  {cell.day}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-zinc-500">
          Rouge = dates de location (début → fin inclus). Le verrouillage
          ±4 jours (préparation / lavage) s’applique à la disponibilité, pas
          à ce calendrier.
          </p>
        </section>

        <section className="grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="mb-3 text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Commandes
            </h2>
            {loading ? (
              <p className="text-sm text-zinc-500">Chargement…</p>
            ) : !orders.length ? (
              <p className="text-sm text-zinc-500">Aucune commande.</p>
            ) : (
              <ul className="divide-y divide-zinc-200 border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {orders.map((o) => (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => void openOrder(o.id)}
                      className={`flex w-full flex-col gap-0.5 px-4 py-3 text-left transition hover:bg-zinc-50 dark:hover:bg-zinc-900 ${
                        selectedId === o.id
                          ? "bg-zinc-100 dark:bg-zinc-900"
                          : ""
                      }`}
                    >
                      <span className="font-medium text-zinc-900 dark:text-zinc-50">
                        {o.client_nom || "Sans nom"}
                      </span>
                      <span className="text-sm text-zinc-500">
                        {o.costume_count} costume
                        {o.costume_count > 1 ? "s" : ""} ·{" "}
                        {o.date_debut ?? "?"} → {o.date_fin ?? "?"} ·{" "}
                        {COMMANDE_STATUT_LABELS[
                          (o.statut as CommandeStatut) ?? "brouillon"
                        ] ?? o.statut}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h2 className="mb-3 text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Détail
            </h2>
            {!selectedId ? (
              <p className="text-sm text-zinc-500">
                Sélectionnez une commande pour voir les costumes.
              </p>
            ) : detailLoading && !lines.length ? (
              <p className="text-sm text-zinc-500">Chargement…</p>
            ) : (
              <div className="space-y-4">
                {selected || detailOrder ? (
                  <div className="space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                    <p>
                      {(detailOrder?.client_nom ?? selected?.client_nom) ||
                        "Sans nom"}{" "}
                      · {detailOrder?.date_debut ?? selected?.date_debut ?? "?"}{" "}
                      → {detailOrder?.date_fin ?? selected?.date_fin ?? "?"}
                    </p>
                    {detailOrder?.client_adresse ? (
                      <p>{detailOrder.client_adresse}</p>
                    ) : null}
                    {(detailOrder?.client_email ||
                      detailOrder?.client_telephone) && (
                      <p>
                        {[detailOrder.client_email, detailOrder.client_telephone]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                ) : null}
                <ul className="divide-y divide-zinc-200 border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                  {lines.map((l) => (
                    <li
                      key={`${l.costume_id}-${l.nom}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <SafeImage
                          src={l.photo_url}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded object-cover"
                          fallback={
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-zinc-100 text-[10px] text-zinc-400 dark:bg-zinc-900">
                              Photo
                            </div>
                          }
                        />
                        <span className="truncate font-medium text-zinc-900 dark:text-zinc-50">
                          {l.nom}
                        </span>
                      </div>
                      <span className="shrink-0 text-zinc-600 dark:text-zinc-400">
                        × {l.quantite}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void loadPieces()}
                  >
                    Voir toutes les pièces (quantités agrégées)
                  </Button>
                  <Button
                    type="button"
                    onClick={() => void printOrder()}
                    disabled={printBusy || !detailOrder}
                  >
                    <Printer className="mr-1.5 h-4 w-4" />
                    {printBusy ? "Préparation…" : "Imprimer"}
                  </Button>
                </div>
                {pieces ? (
                  <div className="overflow-x-auto border border-zinc-200 dark:border-zinc-800">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
                        <tr>
                          <th className="px-3 py-2 font-medium">Pièce</th>
                          <th className="px-3 py-2 font-medium">Catégorie</th>
                          <th className="px-3 py-2 font-medium">Qté</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                        {pieces.map((p) => (
                          <tr key={p.piece_id}>
                            <td className="px-3 py-2 font-medium">{p.nom}</td>
                            <td className="px-3 py-2 text-zinc-500">
                              {p.categorie ?? "—"}
                            </td>
                            <td className="px-3 py-2">{p.quantite}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                <Link
                  href={`/admin/commandes/${selectedId}`}
                  className="inline-block text-sm underline"
                >
                  Ouvrir la fiche commande
                </Link>
              </div>
            )}
          </div>
        </section>
      </div>

      {printOrderData ? (
        <AdminOrderPrintSheet
          order={printOrderData}
          lines={lines}
          pieces={pieces ?? []}
          preview={showPrintPreview}
        />
      ) : null}
    </PageShell>
  );
}
