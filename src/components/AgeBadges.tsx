import { tranchesAgeFromRow } from "@/lib/costume-size";

export const AGE_BADGE_LABELS: Record<string, string> = {
  enfant: "ENFANTS (6 a 10 ans)",
  adolescent: "ADOS (10 à 15 ans)",
  adulte: "ADULTES",
};

const AGE_BADGE_CLASS: Record<string, string> = {
  enfant: "bg-amber-400 text-amber-950",
  adolescent: "bg-sky-600 text-white",
  adulte: "bg-violet-700 text-white",
};

export function ageBadgeLabels(
  tranches: string[] | null | undefined,
  single?: string | null,
): string[] {
  return tranchesAgeFromRow({
    tranches_age: tranches,
    tranche_age: single,
  }).map((value) => AGE_BADGE_LABELS[value] ?? value);
}

export function AgeBadges({
  tranches,
  single,
  size = "md",
}: {
  tranches?: string[] | null;
  single?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const values = tranchesAgeFromRow({
    tranches_age: tranches,
    tranche_age: single,
  });
  if (!values.length) return null;
  const text =
    size === "lg"
      ? "px-3 py-1.5 text-sm sm:text-base"
      : size === "sm"
        ? "px-2 py-0.5 text-[11px]"
        : "px-2.5 py-1 text-xs sm:text-sm";
  return (
    <ul className="flex flex-wrap gap-1.5">
      {values.map((value) => (
        <li
          key={value}
          className={`rounded-md font-bold tracking-wide ${text} ${AGE_BADGE_CLASS[value] ?? "bg-zinc-800 text-white"}`}
        >
          {AGE_BADGE_LABELS[value] ?? value}
        </li>
      ))}
    </ul>
  );
}
