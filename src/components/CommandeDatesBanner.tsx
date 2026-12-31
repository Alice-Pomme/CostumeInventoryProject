"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";
import { DatePickerField } from "@/components/DatePickerField";
import { Button, Field } from "@/components/ui";
import {
  formatRentalRange,
  type RentalDates,
} from "@/lib/rental-dates";
import { clearPanier } from "@/lib/commande-panier";

type Props = {
  dates: RentalDates;
  onChanged: (dates: RentalDates) => void;
};

/** Locked rental period banner with change dialog. */
export function CommandeDatesBanner({ dates, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [debut, setDebut] = useState(dates.debut);
  const [fin, setFin] = useState(dates.fin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/commande/dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ debut, fin }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        dates?: RentalDates;
      };
      if (!res.ok || !data.ok || !data.dates) {
        setError(data.message ?? "Impossible d’enregistrer les dates.");
        return;
      }
      clearPanier();
      onChanged(data.dates);
      setOpen(false);
    } catch {
      setError("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center gap-2 text-sm text-zinc-800 dark:text-zinc-100">
          <CalendarRange className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            Location :{" "}
            <strong className="font-semibold">{formatRentalRange(dates)}</strong>
          </span>
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setDebut(dates.debut);
            setFin(dates.fin);
            setError(null);
            setOpen(true);
          }}
        >
          Modifier les dates
        </Button>
      </div>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal
          aria-labelledby="change-dates-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <form
            onSubmit={save}
            className="w-full max-w-md space-y-4 rounded-lg bg-white p-6 shadow-lg dark:bg-zinc-950"
          >
            <h2
              id="change-dates-title"
              className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
            >
              Modifier la période
            </h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Changer les dates vide le panier et recalcule les disponibilités.
              Cliquez une date pour ouvrir le calendrier.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Début">
                <DatePickerField
                  required
                  value={debut}
                  onChange={(v) => {
                    setDebut(v);
                    if (fin < v) setFin(v);
                  }}
                  aria-label="Date de début"
                />
              </Field>
              <Field label="Fin">
                <DatePickerField
                  required
                  min={debut}
                  value={fin}
                  onChange={setFin}
                  aria-label="Date de fin"
                />
              </Field>
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setOpen(false)}
              >
                Annuler
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
