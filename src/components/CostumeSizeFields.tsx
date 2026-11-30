"use client";

import { useState } from "react";

export const TRANCHE_AGE_OPTIONS = [
  { value: "enfant", label: "Enfant" },
  { value: "adolescent", label: "Adolescent" },
  { value: "adulte", label: "Adulte" },
] as const;

export const TAILLE_OPTIONS = ["XS", "S", "M", "L", "XL"] as const;

export type TrancheAge = (typeof TRANCHE_AGE_OPTIONS)[number]["value"];
export type TailleVetement = (typeof TAILLE_OPTIONS)[number];

type Props = {
  defaultTrancheAge?: string | null;
  defaultTailles?: string[] | null;
};

/** Age band select + clothing size multi-select (XS–XL). */
export function CostumeSizeFields({
  defaultTrancheAge = "",
  defaultTailles = [],
}: Props) {
  const initial = new Set(
    (defaultTailles ?? [])
      .map((t) => String(t).trim().toUpperCase())
      .filter((t): t is TailleVetement =>
        (TAILLE_OPTIONS as readonly string[]).includes(t),
      ),
  );
  const [selected, setSelected] = useState<Set<string>>(initial);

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
      <div className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-700 dark:text-zinc-300">
          Tranche d’âge
        </span>
        <select
          name="tranche_age"
          defaultValue={defaultTrancheAge ?? ""}
          className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
        >
          <option value="">Non précisé</option>
          {TRANCHE_AGE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5 text-sm sm:col-span-1">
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
    </div>
  );
}

export function formatTrancheAge(value: string | null | undefined): string {
  const match = TRANCHE_AGE_OPTIONS.find((o) => o.value === value);
  return match?.label ?? "";
}

export function formatTailles(values: string[] | null | undefined): string {
  if (!values?.length) return "";
  return values.join(", ");
}
