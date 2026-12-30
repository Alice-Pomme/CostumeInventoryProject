import "server-only";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS = 5;
const MAX_EMAIL_SENDS = 3;

const hits = new Map<string, number[]>();
const emailHits = new Map<string, number[]>();

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

/** Hidden field must stay empty. Bots often fill every input. */
export function honeypotFilled(value: unknown): boolean {
  return String(value ?? "").trim().length > 0;
}

function allowSend(
  bucket: Map<string, number[]>,
  key: string,
  max: number,
): boolean {
  const now = Date.now();
  const recent = (bucket.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= max) {
    bucket.set(key, recent);
    return false;
  }
  recent.push(now);
  bucket.set(key, recent);
  return true;
}

export function allowCheckoutSend(ip: string): boolean {
  return allowSend(hits, ip, MAX_SENDS);
}

export function allowCheckoutEmail(email: string): boolean {
  return allowSend(emailHits, email.trim().toLowerCase(), MAX_EMAIL_SENDS);
}

export function isPlausibleEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
}

export function isPlausiblePhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && phone.length <= 40;
}
