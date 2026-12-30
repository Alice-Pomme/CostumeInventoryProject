const ALLOWED_TRANCHE = new Set(["enfant", "adolescent", "adulte"]);
const ALLOWED_TAILLES = new Set(["XS", "S", "M", "L", "XL"]);
const TRANCHE_ORDER = ["enfant", "adolescent", "adulte"] as const;

export const DEFAULT_PRIX_LOCATION = 225;

export function parseTrancheAge(
  value: FormDataEntryValue | null,
): string | null {
  if (value == null) return null;
  const s = String(value).trim().toLowerCase();
  if (!s) return null;
  return ALLOWED_TRANCHE.has(s) ? s : null;
}

/** Multi checkbox name="tranches_age" → ordered unique list. */
export function parseTranchesAge(formData: FormData): string[] {
  const chosen = new Set(
    formData
      .getAll("tranches_age")
      .map((v) => String(v).trim().toLowerCase())
      .filter((v) => ALLOWED_TRANCHE.has(v)),
  );
  // Legacy single field
  const single = parseTrancheAge(formData.get("tranche_age"));
  if (single) chosen.add(single);
  return TRANCHE_ORDER.filter((t) => chosen.has(t));
}

/** Multi checkbox name="tailles" → ordered XS…XL unique list. */
export function parseTailles(formData: FormData): string[] {
  const order = ["XS", "S", "M", "L", "XL"];
  const chosen = new Set(
    formData
      .getAll("tailles")
      .map((v) => String(v).trim().toUpperCase())
      .filter((v) => ALLOWED_TAILLES.has(v)),
  );
  return order.filter((t) => chosen.has(t));
}

export function taillesFromRow(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((v) => String(v).trim().toUpperCase())
    .filter((v) => ALLOWED_TAILLES.has(v));
}

/** Prefer tranches_age[]; fall back to single tranche_age. */
export function tranchesAgeFromRow(row: {
  tranches_age?: unknown;
  tranche_age?: unknown;
}): string[] {
  if (Array.isArray(row.tranches_age) && row.tranches_age.length) {
    const chosen = new Set(
      row.tranches_age
        .map((v) => String(v).trim().toLowerCase())
        .filter((v) => ALLOWED_TRANCHE.has(v)),
    );
    return TRANCHE_ORDER.filter((t) => chosen.has(t));
  }
  const single =
    typeof row.tranche_age === "string"
      ? row.tranche_age.trim().toLowerCase()
      : "";
  return single && ALLOWED_TRANCHE.has(single) ? [single] : [];
}

export function parsePrixLocation(
  value: FormDataEntryValue | null | undefined,
): number {
  if (value == null || value === "") return DEFAULT_PRIX_LOCATION;
  const n = Number(String(value).replace(",", "."));
  if (!Number.isFinite(n) || n < 0) return DEFAULT_PRIX_LOCATION;
  return Math.round(n * 100) / 100;
}

export function prixFromRow(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw * 100) / 100);
  }
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw.replace(",", "."));
    if (Number.isFinite(n)) return Math.max(0, Math.round(n * 100) / 100);
  }
  return DEFAULT_PRIX_LOCATION;
}

export function formatPrix(value: number): string {
  return new Intl.NumberFormat("fr-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

/** Customer size line. Sizes are information only. */
export function formatTaillesClient(values: string[] | null | undefined): string {
  const sizes = taillesFromRow(values ?? []);
  if (!sizes.length) {
    return "Tailles variées, à confirmer avec un gestionnaire";
  }
  if (sizes.length === 1) return `Taille ajustable : ${sizes[0]}`;
  return `Taille ajustable : ${sizes[0]} à ${sizes[sizes.length - 1]}`;
}
