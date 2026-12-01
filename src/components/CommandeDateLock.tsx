"use client";

import { useState } from "react";
import { DatePickerField } from "@/components/DatePickerField";
import { Button, Field, PageShell } from "@/components/ui";
import type { RentalDates } from "@/lib/rental-dates";

type Props = {
  onLocked: (dates: RentalDates) => void;
};

/** First-entry gate: lock rental dates once before browsing the catalog. */
export function CommandeDateLock({ onLocked }: Props) {
  const today = new Date().toISOString().slice(0, 10);
  const [debut, setDebut] = useState(today);
  const [fin, setFin] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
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
      onLocked(data.dates);
    } catch {
      setError("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      title="Commander"
      description="Choisissez d’abord la période de location. Les disponibilités et le panier s’y rattachent."
    >
      <form
        onSubmit={submit}
        className="max-w-lg space-y-4 rounded-lg border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-950"
      >
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Période de location
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Une seule fois pour cette session — vous pourrez la modifier plus tard
          via la bannière. Cliquez une date pour ouvrir le calendrier.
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
        <Button type="submit" disabled={busy}>
          {busy ? "Enregistrement…" : "Voir le catalogue"}
        </Button>
      </form>
    </PageShell>
  );
}
