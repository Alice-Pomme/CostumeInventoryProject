/** Cookie + helpers for the locked rental date range on Commande. */

export const RENTAL_DATES_COOKIE = "commande_rental_dates";

export type RentalDates = {
  debut: string;
  fin: string;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T12:00:00`);
  return !Number.isNaN(d.getTime());
}

export function parseRentalDates(
  raw: string | null | undefined,
): RentalDates | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { debut?: unknown; fin?: unknown };
    const debut = String(parsed.debut ?? "").trim();
    const fin = String(parsed.fin ?? "").trim();
    if (!isIsoDate(debut) || !isIsoDate(fin)) return null;
    if (fin < debut) return null;
    return { debut, fin };
  } catch {
    return null;
  }
}

export function serializeRentalDates(dates: RentalDates): string {
  return JSON.stringify({ debut: dates.debut, fin: dates.fin });
}

export function formatRentalRange(dates: RentalDates): string {
  const opts: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  };
  const a = new Date(`${dates.debut}T12:00:00`).toLocaleDateString("fr-CA", opts);
  const b = new Date(`${dates.fin}T12:00:00`).toLocaleDateString("fr-CA", opts);
  return `${a} → ${b}`;
}

/** Days costumes stay unavailable after rental end (wash / dry / reassemble). */
export const POST_RENTAL_HOLD_DAYS = 5;

/** Add calendar days to an ISO date (YYYY-MM-DD), returning ISO. */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Inclusive hold end = rental fin + POST_RENTAL_HOLD_DAYS. */
export function reservationHoldEnd(
  dateFin: string,
  holdDays: number = POST_RENTAL_HOLD_DAYS,
): string {
  return addDaysIso(dateFin, holdDays);
}

/**
 * Inclusive calendar days from debut→fin (YYYY-MM-DD), UTC noon anchors.
 * Used for admin calendar paint — never include post-rental hold days.
 */
export function eachDateInclusive(debut: string, fin: string): string[] {
  if (!isIsoDate(debut) || !isIsoDate(fin) || fin < debut) return [];
  const out: string[] = [];
  const cur = new Date(`${debut}T12:00:00Z`);
  const end = new Date(`${fin}T12:00:00Z`);
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

/** True when iso day falls inside rental début→fin (hold days excluded). */
export function isRentalCalendarDay(
  iso: string,
  debut: string | null | undefined,
  fin: string | null | undefined,
): boolean {
  if (!iso || !debut || !fin) return false;
  if (!isIsoDate(iso) || !isIsoDate(debut) || !isIsoDate(fin)) return false;
  return iso >= debut && iso <= fin;
}
