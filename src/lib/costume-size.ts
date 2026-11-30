const ALLOWED_TRANCHE = new Set(["enfant", "adolescent", "adulte"]);
const ALLOWED_TAILLES = new Set(["XS", "S", "M", "L", "XL"]);

export function parseTrancheAge(
  value: FormDataEntryValue | null,
): string | null {
  if (value == null) return null;
  const s = String(value).trim().toLowerCase();
  if (!s) return null;
  return ALLOWED_TRANCHE.has(s) ? s : null;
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
