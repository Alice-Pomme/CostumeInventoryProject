import { NextResponse } from "next/server";
import { getManager } from "@/lib/auth/manager";
import { createSessionClient, hasAuthEnv } from "@/lib/supabase/session";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  if (!hasAuthEnv()) {
    return NextResponse.json(
      { ok: false, message: "Connexion indisponible." },
      { status: 503, headers: NO_STORE },
    );
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Requête invalide." },
      { status: 400, headers: NO_STORE },
    );
  }

  const email = String(body.email ?? "").trim();
  const password = String(body.password ?? "");
  if (!email || !password) {
    return NextResponse.json(
      { ok: false, message: "Courriel et mot de passe requis." },
      { status: 400, headers: NO_STORE },
    );
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Courriel ou mot de passe incorrect." },
      { status: 401, headers: NO_STORE },
    );
  }

  const manager = await getManager();
  if (!manager) {
    await supabase.auth.signOut();
    return NextResponse.json(
      { ok: false, message: "Ce compte n’est pas un compte gestionnaire." },
      { status: 403, headers: NO_STORE },
    );
  }

  return NextResponse.json(
    { ok: true, admin: manager.role === "admin" },
    { headers: NO_STORE },
  );
}
