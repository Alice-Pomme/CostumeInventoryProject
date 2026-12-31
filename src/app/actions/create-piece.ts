"use server";

import { redirect } from "next/navigation";
import { managerUnauthorizedMessage, requireManager } from "@/lib/auth/manager";
import { createServiceClient } from "@/lib/supabase/admin";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { isMissingCouleurError } from "@/lib/piece-columns";

function emptyToNull(value: FormDataEntryValue | null): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

/**
 * Minimal create action — mirrors createCostume (redirect on success/failure).
 * Kept in its own file so /pieces does not pull in photo/storage code.
 */
export async function createPieceForm(formData: FormData): Promise<void> {
  try {
    await requireManager();
  } catch {
    throw new Error(managerUnauthorizedMessage());
  }

  if (!hasSupabaseEnv()) {
    throw new Error(
      "Connexion Supabase absente. Vérifiez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  const nom = String(formData.get("nom") ?? "").trim();
  if (!nom) throw new Error("Le nom est obligatoire.");

  const supabase = createServiceClient();
  const baseInsert = {
    nom,
    categorie: emptyToNull(formData.get("categorie")),
    stock_total: Number(formData.get("stock_total") || 0),
    notes: emptyToNull(formData.get("notes")),
  };
  let { data, error } = await supabase
    .from("pieces")
    .insert({
      ...baseInsert,
      couleur: emptyToNull(formData.get("couleur")),
    })
    .select("id")
    .single();
  if (error && isMissingCouleurError(error.message)) {
    ({ data, error } = await supabase
      .from("pieces")
      .insert(baseInsert)
      .select("id")
      .single());
  }

  if (error || !data) {
    throw new Error("Échec de l’enregistrement. Vérifiez Supabase.");
  }

  // Stay on the list after create — detail used to crash the host after save.
  redirect("/pieces");
}
