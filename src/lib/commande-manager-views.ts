import type { CommandeStatut } from "@/types/database";

/** Approved rentals (visible to employees). */
export const COMMANDE_STATUTS_APPROUVES: CommandeStatut[] = [
  "confirmee",
  "en_cours",
];

/** Employees may see these in lists and calendar (not en_attente or brouillon). */
export const COMMANDE_STATUTS_VISIBLES_EMPLOYE: CommandeStatut[] = [
  "confirmee",
  "en_cours",
  "terminee",
];

export function isStatutApprouve(statut: string | null | undefined): boolean {
  const s = (statut ?? "brouillon") as CommandeStatut;
  return COMMANDE_STATUTS_APPROUVES.includes(s);
}

export function employePeutVoirCommande(statut: string | null | undefined): boolean {
  const s = (statut ?? "brouillon") as CommandeStatut;
  return COMMANDE_STATUTS_VISIBLES_EMPLOYE.includes(s);
}

/** Brouillon never appears on the manager calendar. */
export function afficherSurCalendrier(statut: string | null | undefined): boolean {
  return (statut ?? "brouillon") !== "brouillon";
}

export function couleurCalendrierClasse(statut: string | null | undefined): string {
  const s = statut ?? "brouillon";
  if (s === "en_attente") {
    return "bg-red-600 text-white";
  }
  if (isStatutApprouve(s)) {
    return "bg-emerald-600 text-white";
  }
  if (s === "terminee") {
    return "bg-emerald-700/80 text-white";
  }
  return "bg-zinc-500 text-white";
}

/** List order: en attente → approuvées → brouillon → autres. */
export function triCommandesParStatut(
  a: { statut: string | null; date_debut: string | null },
  b: { statut: string | null; date_debut: string | null },
): number {
  const bucket = (statut: string | null) => {
    const s = statut ?? "brouillon";
    if (s === "en_attente") return 0;
    if (s === "brouillon") return 2;
    if (s === "annulee") return 3;
    return 1;
  };
  const d = bucket(a.statut) - bucket(b.statut);
  if (d !== 0) return d;
  const da = a.date_debut ?? "";
  const db = b.date_debut ?? "";
  return db.localeCompare(da);
}