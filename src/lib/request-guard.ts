import "server-only";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS = 5;

const hits = new Map<string, number[]>();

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

export function allowCheckoutSend(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_SENDS) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}
