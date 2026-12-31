"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageShell } from "@/components/ui";
import type { ManagerRole } from "@/lib/auth/manager";
import {
  afficherSurCalendrier,
  couleurCalendrierClasse,
  triCommandesParStatut,
} from "@/lib/commande-manager-views";
import { eachDateInclusive, isRentalCalendarDay } from "@/lib/rental-dates";
import {
  COMMANDE_STATUT_LABELS,
  type CommandeStatut,
} from "@/types/database";

type OrderSummary = {
  id: string;
  client_nom: string | null;
  client_ville: string | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string;
  costume_count: number;
};

type DayBooking = {
  id: string;
  client_nom: string | null;
  client_ville: string | null;
  statut: string;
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

function bookingLabel(b: DayBooking): string {
  const nom = b.client_nom?.trim() || "Sans nom";
  const ville = b.client_ville?.trim();
  return ville ? `${nom} · ${ville}` : nom;
}

/** Calendrier des réservations + liste des commandes (gestionnaires). */
export function AdminCommandesClient({
  managerRole,
}: {
  managerRole: ManagerRole;
}) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
        setError(data.message ?? "Impossible de charger les commandes.");
        return;
      }
      const list = [...(data.commandes ?? [])].sort((a, b) =>
        triCommandesParStatut(
          { statut: a.statut, date_debut: a.date_debut },
          { statut: b.statut, date_debut: b.date_debut },
        ),
      );
      setOrders(list);
      setWarnings(data.warnings ?? []);
    } catch {
      setError("Erreur réseau.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const bookingsByDay = useMemo(() => {
    const map = new Map<string, DayBooking[]>();
    for (const o of orders) {
      if (!afficherSurCalendrier(o.statut) || !o.date_debut || !o.date_fin) {
        continue;
      }
      const booking: DayBooking = {
        id: o.id,
        client_nom: o.client_nom,
        client_ville: o.client_ville,
        statut: o.statut,
      };
      for (const d of eachDateInclusive(o.date_debut, o.date_fin)) {
        if (!isRentalCalendarDay(d, o.date_debut, o.date_fin)) continue;
        const list = map.get(d) ?? [];
        if (!list.some((x) => x.id === o.id)) list.push(booking);
        map.set(d, list);
      }
    }
    for (const [day, list] of map) {
      map.set(
        day,
        [...list].sort((a, b) =>
          (a.client_nom ?? "").localeCompare(b.client_nom ?? "", "fr"),
        ),
      );
    }
    return map;
  }, [orders]);

  const cells = useMemo(() => {
    const firstDow = new Date(year, month, 1).getDay();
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

  const isEmploye = managerRole === "gestionnaire";

  return (
    <PageShell
      title="Commandes"
      description={
        isEmploye
          ? "Calendrier et réservations confirmées."
          : "Calendrier des locations, demandes en attente et brouillons."
      }
      actions={
        <Link
          href="/commandes/nouvelle"
          className="text-sm text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
        >
          Nouvelle commande (manuel)
        </Link>
      }
    >
      {warnings.map((w) => (
        <p
          key={w}
          className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
        >
          {w}
        </p>
      ))}
      {error ? (
        <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      ) : null}

      <section className="mb-10">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold capitalize text-zinc-900 dark:text-zinc-50">
            {monthLabel(year, month)}
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900"
              onClick={() => shiftMonth(-1)}
              aria-label="Mois précédent"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900"
              onClick={() => shiftMonth(1)}
              aria-label="Mois suivant"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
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
              return <div key={`e-${i}`} className="min-h-[4.5rem]" />;
            }
            const dayBookings = bookingsByDay.get(cell.iso) ?? [];
            const visible = dayBookings.slice(0, 3);
            const extra = dayBookings.length - visible.length;
            return (
              <div
                key={cell.iso}
                className="flex min-h-[4.5rem] flex-col gap-0.5 rounded-md border border-zinc-200 bg-zinc-50 p-0.5 dark:border-zinc-800 dark:bg-zinc-900/40"
              >
                <span className="px-1 text-[10px] font-semibold text-zinc-500">
                  {cell.day}
                </span>
                <div className="flex min-h-0 flex-1 flex-col gap-0.5">
                  {visible.map((b) => (
                    <Link
                      key={`${cell.iso}-${b.id}`}
                      href={`/commandes/${b.id}`}
                      title={bookingLabel(b)}
                      className={`flex flex-1 flex-col justify-center overflow-hidden rounded px-0.5 py-0.5 text-[9px] leading-tight font-medium ${couleurCalendrierClasse(b.statut)}`}
                    >
                      <span className="line-clamp-2">{bookingLabel(b)}</span>
                    </Link>
                  ))}
                  {extra > 0 ? (
                    <span className="text-center text-[9px] text-zinc-500">
                      +{extra}
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Rouge = en attente · vert = approuvé (confirmée / en cours). Les
          brouillons n’apparaissent pas au calendrier. Dates = début → fin de
          location.
        </p>
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Réservations
        </h2>
        {loading ? (
          <p className="text-sm text-zinc-500">Chargement…</p>
        ) : !orders.length ? (
          <p className="text-sm text-zinc-500">Aucune commande.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {orders.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/commandes/${o.id}`}
                  className="block px-4 py-3 transition hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium text-zinc-900 dark:text-zinc-50">
                      {o.client_nom || "Sans nom"}
                      {o.client_ville?.trim() ? (
                        <span className="font-normal text-zinc-500">
                          {" "}
                          · {o.client_ville.trim()}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">
                      {COMMANDE_STATUT_LABELS[
                        (o.statut as CommandeStatut) ?? "brouillon"
                      ] ?? o.statut}
                    </span>
                  </div>
                  <span className="text-sm text-zinc-500">
                    {o.costume_count} costume
                    {o.costume_count > 1 ? "s" : ""} · {o.date_debut ?? "?"} →{" "}
                    {o.date_fin ?? "?"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageShell>
  );
}