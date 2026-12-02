"use client";

import { useState } from "react";
import { DEFAULT_PRIX_LOCATION } from "@/lib/costume-size";

export const TRANCHE_AGE_OPTIONS = [
  { value: "enfant", label: "Enfant" },
  { value: "adolescent", label: "Adolescent" },
  { value: "adulte", label: "Adulte" },
] as const;

export const TAILLE_OPTIONS = ["XS", "S", "M", "L", "XL"] as const;

export type TrancheAge = (typeof TRANCHE_AGE_OPTIONS)[number]["value"];
export type TailleVetement = (typeof TAILLE_OPTIONS)[number];

type Props = {
  /** Legacy single value — merged into multi defaults. */
  defaultTrancheAge?: string | null;
  defaultTranchesAge?: string[] | null;
  defaultTailles?: string[] | null;
  defaultPrix?: number | null;
  showPrix?: boolean;
};

function initialAges(
  multi: string[] | null | undefined,
  single: string | null | undefined,
): Set<string> {
  const fromMulti = (multi ?? [])
    .map((t) => String(t).trim().toLowerCase())
    .filter((t): t is TrancheAge =>
      (TRANCHE_AGE_OPTIONS as readonly { value: string }[]).some(
        (o) => o.value === t,
      ),
    );
  if (fromMulti.length) return new Set(fromMulti);
  const s = (single ?? "").trim().toLowerCase();
  if (s && TRANCHE_AGE_OPTIONS.some((o) => o.value === s)) return new Set([s]);
  // Default for new costumes: Adolescent + Adulte
  return new Set(["adolescent", "adulte"]);
}

/** Age multi-select + sizes + optional prix location. */
export function CostumeSizeFields({
  defaultTrancheAge = "",
  defaultTranchesAge = null,
  defaultTailles = [],
  defaultPrix = DEFAULT_PRIX_LOCATION,
  showPrix = true,
}: Props) {
  const [ages, setAges] = useState<Set<string>>(() =>
    initialAges(defaultTranchesAge, defaultTrancheAge),
  );
  const initial = new Set(
    (defaultTailles ?? [])
      .map((t) => String(t).trim().toUpperCase())
      .filter((t): t is TailleVetement =>
        (TAILLE_OPTIONS as readonly string[]).includes(t),
      ),
  );
  const [selected, setSelected] = useState<Set<string>>(initial);

  function toggleAge(value: string) {
    setAges((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  function toggle(size: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(size)) next.delete(size);
      else next.add(size);
      return next;
    });
  }

  return (
    <div className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
      <div className="flex flex-col gap-1.5 text-sm sm:col-span-2">
        <span className="font-medium text-zinc-700 dark:text-zinc-300">
          Tranches d’âge
        </span>
        <p className="text-xs text-zinc-500">
          Sélection multiple — la plupart des costumes sont Adolescent et
          Adulte.
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          {TRANCHE_AGE_OPTIONS.map((o) => {
            const on = ages.has(o.value);
            return (
              <label
                key={o.value}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                  on
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-900"
                }`}
              >
                <input
                  type="checkbox"
                  name="tranches_age"
                  value={o.value}
                  checked={on}
                  onChange={() => toggleAge(o.value)}
                  className="sr-only"
                />
                {o.label}
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-700 dark:text-zinc-300">
          Tailles
        </span>
        <p className="text-xs text-zinc-500">
          Sélection multiple — un costume peut couvrir plusieurs tailles.
        </p>
        <div className="mt-1 flex flex-wrap gap-2">
          {TAILLE_OPTIONS.map((size) => {
            const on = selected.has(size);
            return (
              <label
                key={size}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                  on
                    ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
                    : "border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-900"
                }`}
              >
                <input
                  type="checkbox"
                  name="tailles"
                  value={size}
                  checked={on}
                  onChange={() => toggle(size)}
                  className="sr-only"
                />
                {size}
              </label>
            );
          })}
        </div>
      </div>

      {showPrix ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Prix de location ($)
          </span>
          <input
            type="number"
            name="prix_location"
            min={0}
            step="0.01"
            defaultValue={defaultPrix ?? DEFAULT_PRIX_LOCATION}
            className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
          />
        </div>
      ) : null}
    </div>
  );
}

export function formatTrancheAge(value: string | null | undefined): string {
  const match = TRANCHE_AGE_OPTIONS.find((o) => o.value === value);
  return match?.label ?? "";
}

export function formatTranchesAge(
  values: string[] | string | null | undefined,
): string {
  if (Array.isArray(values)) {
    return values
      .map((v) => formatTrancheAge(v))
      .filter(Boolean)
      .join(", ");
  }
  return formatTrancheAge(values);
}

export function formatTailles(values: string[] | null | undefined): string {
  if (!values?.length) return "";
  return values.join(", ");
}
