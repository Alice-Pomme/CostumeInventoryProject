"use client";

import { SafeImage } from "@/components/SafeImage";
import { COMMANDE_STATUT_LABELS, type CommandeStatut } from "@/types/database";

export type AdminPrintOrder = {
  id: string;
  client_nom: string | null;
  client_adresse?: string | null;
  client_email?: string | null;
  client_telephone?: string | null;
  date_debut: string | null;
  date_fin: string | null;
  statut: string;
};

export type AdminPrintLine = {
  costume_id: string;
  nom: string;
  photo_url?: string | null;
  quantite: number;
};

export type AdminPrintPiece = {
  piece_id: string;
  nom: string;
  categorie: string | null;
  quantite: number;
};

type Props = {
  order: AdminPrintOrder;
  lines: AdminPrintLine[];
  pieces: AdminPrintPiece[];
  /** Show on screen as well as print (aperçu). */
  preview?: boolean;
};

function formatDay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-CA", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Print-only sheet for an admin commande (client, dates, costumes, pièces). */
export function AdminOrderPrintSheet({
  order,
  lines,
  pieces,
  preview = false,
}: Props) {
  const statut =
    COMMANDE_STATUT_LABELS[(order.statut as CommandeStatut) ?? "brouillon"] ??
    order.statut;

  return (
    <article
      id="admin-order-print"
      className={
        preview
          ? "mt-10 border border-zinc-300 bg-white p-6 text-black print:mt-0 print:border-0 print:p-0"
          : "hidden print:block"
      }
      data-testid="admin-order-print"
    >
      <header className="mb-6 border-b border-black pb-4">
        <p className="text-xs uppercase tracking-wide text-zinc-600">
          Bon de commande — inventaire costumes
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-black">
          {order.client_nom?.trim() || "Sans nom"}
        </h1>
        <dl className="mt-3 grid gap-1 text-sm text-black sm:grid-cols-2">
          <div>
            <dt className="inline font-medium">Adresse : </dt>
            <dd className="inline whitespace-pre-wrap">
              {order.client_adresse?.trim() || "—"}
            </dd>
          </div>
          <div>
            <dt className="inline font-medium">Courriel : </dt>
            <dd className="inline">{order.client_email?.trim() || "—"}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Téléphone : </dt>
            <dd className="inline">{order.client_telephone?.trim() || "—"}</dd>
          </div>
          <div>
            <dt className="inline font-medium">Statut : </dt>
            <dd className="inline">{statut}</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm text-black">
          <span className="font-medium">Période de location : </span>
          {formatDay(order.date_debut)} → {formatDay(order.date_fin)}
        </p>
      </header>

      <section className="mb-6">
        <h2 className="mb-3 text-lg font-semibold text-black">Costumes</h2>
        <ul className="space-y-3">
          {lines.map((l) => (
            <li
              key={`${l.costume_id}-${l.nom}`}
              className="flex items-center gap-3 border border-zinc-300 p-2"
            >
              <SafeImage
                src={l.photo_url}
                alt=""
                className="h-16 w-16 shrink-0 object-cover"
                fallback={
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center border border-zinc-300 text-[10px] text-zinc-500">
                    Photo
                  </div>
                }
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-black">{l.nom}</p>
                <p className="text-sm text-zinc-700">Quantité : {l.quantite}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold text-black">
          Pièces et accessoires (agrégés)
        </h2>
        {pieces.length === 0 ? (
          <p className="text-sm text-zinc-700">
            Aucune pièce agrégée pour cette commande.
          </p>
        ) : (
          <table className="w-full border-collapse text-left text-sm text-black">
            <thead>
              <tr>
                <th className="border border-zinc-400 bg-zinc-100 px-2 py-1.5 font-medium">
                  Pièce
                </th>
                <th className="border border-zinc-400 bg-zinc-100 px-2 py-1.5 font-medium">
                  Catégorie
                </th>
                <th className="border border-zinc-400 bg-zinc-100 px-2 py-1.5 font-medium">
                  Qté
                </th>
              </tr>
            </thead>
            <tbody>
              {pieces.map((p) => (
                <tr key={p.piece_id}>
                  <td className="border border-zinc-400 px-2 py-1.5">
                    {p.nom}
                  </td>
                  <td className="border border-zinc-400 px-2 py-1.5">
                    {p.categorie ?? "—"}
                  </td>
                  <td className="border border-zinc-400 px-2 py-1.5">
                    {p.quantite}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="mt-8 text-xs text-zinc-500">
        Document généré pour préparation / remise — inventaire costumes.
      </p>
    </article>
  );
}
