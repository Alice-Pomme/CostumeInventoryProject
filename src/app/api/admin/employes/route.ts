import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAdminOrResponse } from "@/lib/auth/manager";
import { sendInvitationEmail } from "@/lib/mail-hooks";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

function missingTable(message: string | undefined): boolean {
  const lower = (message ?? "").toLowerCase();
  return (
    lower.includes("gestionnaires") ||
    lower.includes("invitations_employes") ||
    lower.includes("schema cache") ||
    lower.includes("does not exist")
  );
}

export async function GET() {
  const gate = await requireAdminOrResponse();
  if (gate instanceof Response) return gate;
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { ok: false, message: "Supabase non configuré." },
      { status: 503, headers: NO_STORE },
    );
  }
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("gestionnaires")
    .select("user_id, email, role, created_at")
    .order("email");
  if (error) {
    return NextResponse.json(
      {
        ok: false,
        message: missingTable(error.message)
          ? "Exécutez docs/sql/catalogue-access.sql pour activer les employés."
          : "Impossible de lire les employés.",
      },
      { status: 502, headers: NO_STORE },
    );
  }
  return NextResponse.json(
    { ok: true, employes: data ?? [] },
    { headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  const gate = await requireAdminOrResponse();
  if (gate instanceof Response) return gate;
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { ok: false, message: "Supabase non configuré." },
      { status: 503, headers: NO_STORE },
    );
  }

  let body: { email?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Requête invalide." },
      { status: 400, headers: NO_STORE },
    );
  }
  const email = String(body.email ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { ok: false, message: "Un courriel valide est obligatoire." },
      { status: 400, headers: NO_STORE },
    );
  }

  const supabase = createServiceClient();
  const token = randomBytes(24).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const inserted = await supabase
    .from("invitations_employes")
    .insert({
      email,
      invited_by: gate.userId,
      token_hash: tokenHash,
      statut: "enregistree",
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) {
    return NextResponse.json(
      {
        ok: false,
        message: missingTable(inserted.error?.message)
          ? "Exécutez docs/sql/catalogue-access.sql pour enregistrer les invitations."
          : "Impossible d’enregistrer l’invitation.",
      },
      { status: 502, headers: NO_STORE },
    );
  }

  await sendInvitationEmail({ email, invitationId: inserted.data.id });
  return NextResponse.json(
    {
      ok: true,
      message:
        "Invitation enregistrée. Le courriel n’est pas encore branché, donc aucun message n’a été envoyé.",
    },
    { headers: NO_STORE },
  );
}

export async function DELETE(request: Request) {
  const gate = await requireAdminOrResponse();
  if (gate instanceof Response) return gate;
  const url = new URL(request.url);
  const userId = String(url.searchParams.get("user_id") ?? "").trim();
  if (!userId) {
    return NextResponse.json(
      { ok: false, message: "Employé manquant." },
      { status: 400, headers: NO_STORE },
    );
  }
  if (userId === gate.userId) {
    return NextResponse.json(
      { ok: false, message: "L’administrateur ne peut pas se supprimer." },
      { status: 400, headers: NO_STORE },
    );
  }

  const supabase = createServiceClient();
  const existing = await supabase
    .from("gestionnaires")
    .select("user_id, role")
    .eq("user_id", userId)
    .maybeSingle();
  if (existing.error) {
    return NextResponse.json(
      { ok: false, message: "Impossible de lire cet employé." },
      { status: 502, headers: NO_STORE },
    );
  }
  if (!existing.data) {
    return NextResponse.json(
      { ok: false, message: "Employé introuvable." },
      { status: 404, headers: NO_STORE },
    );
  }
  if (existing.data.role === "admin") {
    return NextResponse.json(
      { ok: false, message: "Le compte administrateur ne peut pas être supprimé ici." },
      { status: 400, headers: NO_STORE },
    );
  }

  const removed = await supabase
    .from("gestionnaires")
    .delete()
    .eq("user_id", userId);
  if (removed.error) {
    return NextResponse.json(
      { ok: false, message: "Suppression impossible." },
      { status: 502, headers: NO_STORE },
    );
  }
  await supabase.auth.admin.deleteUser(userId);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
