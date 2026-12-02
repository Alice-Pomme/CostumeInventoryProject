import { NextResponse } from "next/server";
import { requireViewerOrResponse } from "@/lib/auth/require-viewer";
import {
  isIsoDate,
  RENTAL_DATES_COOKIE,
  serializeRentalDates,
  parseRentalDates,
} from "@/lib/rental-dates";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export async function GET(request: Request) {
  const identity = await requireViewerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion Cursor requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  const cookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${RENTAL_DATES_COOKIE}=`));
  const raw = cookie
    ? decodeURIComponent(cookie.slice(RENTAL_DATES_COOKIE.length + 1))
    : null;
  const dates = parseRentalDates(raw);
  return NextResponse.json({ ok: true, dates }, { headers: NO_STORE });
}

export async function POST(request: Request) {
  const identity = await requireViewerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, message: "Connexion Cursor requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  let body: { debut?: unknown; fin?: unknown; clear?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Requête invalide." },
      { status: 400, headers: NO_STORE },
    );
  }

  if (body.clear) {
    const res = NextResponse.json(
      { ok: true, dates: null },
      { headers: NO_STORE },
    );
    res.cookies.set(RENTAL_DATES_COOKIE, "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
      httpOnly: false,
    });
    return res;
  }

  const debut = String(body.debut ?? "").trim();
  const fin = String(body.fin ?? "").trim();
  if (!isIsoDate(debut) || !isIsoDate(fin)) {
    return NextResponse.json(
      { ok: false, message: "Dates invalides." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (fin < debut) {
    return NextResponse.json(
      {
        ok: false,
        message: "La date de fin doit être le même jour ou après le début.",
      },
      { status: 400, headers: NO_STORE },
    );
  }

  const dates = { debut, fin };
  const res = NextResponse.json({ ok: true, dates }, { headers: NO_STORE });
  res.cookies.set(RENTAL_DATES_COOKIE, serializeRentalDates(dates), {
    path: "/",
    maxAge: MAX_AGE,
    sameSite: "lax",
    httpOnly: false,
  });
  return res;
}
