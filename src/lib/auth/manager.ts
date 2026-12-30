import "server-only";

import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createSessionClient, hasAuthEnv } from "@/lib/supabase/session";

export type ManagerRole = "admin" | "gestionnaire";

export type Manager = {
  userId: string;
  email: string;
  role: ManagerRole;
};

const NO_STORE = { "Cache-Control": "private, no-store" };

function isMissingRelation(message: string | null | undefined): boolean {
  if (!message) return false;
  const lower = message.toLowerCase();
  return (
    lower.includes("gestionnaires") &&
    (lower.includes("does not exist") ||
      lower.includes("schema cache") ||
      lower.includes("could not find"))
  );
}

async function roleFromTable(
  userId: string,
): Promise<ManagerRole | null | "missing_table"> {
  if (!hasSupabaseEnv()) return null;
  const admin = createServiceClient();
  const { data, error } = await admin
    .from("gestionnaires")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (isMissingRelation(error.message)) return "missing_table";
    console.error("gestionnaires lookup failed");
    return null;
  }
  const role = data && typeof data === "object" ? (data as { role?: unknown }).role : null;
  if (role === "admin" || role === "gestionnaire") return role;
  return null;
}

/**
 * Current manager, or null. Customers have no account and never match.
 * A signed-in Auth user is not a manager unless gestionnaires (or, before that
 * table exists, app_metadata set only by the service role) says so.
 */
export async function getManager(): Promise<Manager | null> {
  if (!hasAuthEnv()) return null;
  try {
    const supabase = await createSessionClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    const user = data.user;
    const email = (user.email ?? "").trim();
    const tableRole = await roleFromTable(user.id);
    if (tableRole === "admin" || tableRole === "gestionnaire") {
      return { userId: user.id, email, role: tableRole };
    }
    if (tableRole === "missing_table") {
      const meta = user.app_metadata?.role;
      if (meta === "admin" || meta === "gestionnaire") {
        return { userId: user.id, email, role: meta };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function requireManager(): Promise<Manager> {
  const manager = await getManager();
  if (!manager) {
    throw new Error("Connexion gestionnaire requise.");
  }
  return manager;
}

export async function requireAdmin(): Promise<Manager> {
  const manager = await requireManager();
  if (manager.role !== "admin") {
    throw new Error("Seul l’administrateur peut gérer les employés.");
  }
  return manager;
}

export async function requireManagerOrResponse(
  _request?: Request,
): Promise<Manager | Response> {
  const manager = await getManager();
  if (!manager) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }
  return manager;
}

export async function requireAdminOrResponse(): Promise<Manager | Response> {
  const manager = await getManager();
  if (!manager) {
    return NextResponse.json(
      { ok: false, message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }
  if (manager.role !== "admin") {
    return NextResponse.json(
      { ok: false, message: "Seul l’administrateur peut gérer les employés." },
      { status: 403, headers: NO_STORE },
    );
  }
  return manager;
}

export async function requireManagerPage(nextPath?: string): Promise<Manager> {
  const manager = await getManager();
  if (!manager) {
    const next = nextPath ? `?suivant=${encodeURIComponent(nextPath)}` : "";
    redirect(`/connexion${next}`);
  }
  return manager;
}

export async function requireAdminPage(): Promise<Manager> {
  const manager = await requireManagerPage("/admin/employes");
  if (manager.role !== "admin") {
    redirect("/commande");
  }
  return manager;
}

export function managerUnauthorizedMessage(): string {
  return "Connexion gestionnaire requise.";
}
