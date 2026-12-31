"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { AgeBadges } from "@/components/AgeBadges";
import { CommandeDateLock } from "@/components/CommandeDateLock";
import { CommandeDatesBanner } from "@/components/CommandeDatesBanner";
import { SafeImage } from "@/components/SafeImage";
import { Button, Field, PageShell, TextInput, TextArea } from "@/components/ui";
import {
  clearPanier,
  readPanier,
  setPanierLineQty,
  type PanierState,
} from "@/lib/commande-panier";
import { formatPrix } from "@/lib/costume-size";
import {
  parseRentalDates,
  RENTAL_DATES_COOKIE,
  type RentalDates,
} from "@/lib/rental-dates";

type AvailMap = Record<
  string,
  {
    disponible: number;
    prix: number;
    tranches_age?: string[];
    tranche_age?: string | null;
  }
>;

export const CONFIRMATION_STORAGE_KEY = "costume-demande-confirmation-v1";

const qtyBtnClass = "h-10 w-10 shrink-0 p-0";
const qtyIconClass = "h-5 w-5";

function readDatesFromCookie(): RentalDates | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${RENTAL_DATES_COOKIE}=`));
  if (!match) return null;
  return parseRentalDates(
    decodeURIComponent(match.slice(RENTAL_DATES_COOKIE.length + 1)),
  );
}

export function CommandePanierClient({
  initialDates,
}: {
  initialDates: RentalDates | null;
}) {
  const router = useRouter();
  const [dates, setDates] = useState<RentalDates | null>(initialDates);
  const [panier, setPanier] = useState<PanierState | null>(null);
  const [avail, setAvail] = useState<AvailMap>({});
  const [clientNom, setClientNom] = useState("");
  const [clientAdresse, setClientAdresse] = useState("");
  const [clientVille, setClientVille] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientTelephone, setClientTelephone] = useState("");
  const [siteWeb, setSiteWeb] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setPanier(readPanier());
  }, []);

  useEffect(() => {
    if (!dates) {
      const fromCookie = readDatesFromCookie();
      if (fromCookie) setDates(fromCookie);
      return;
    }
    refresh();
  }, [dates, refresh]);

  useEffect(() => {
    if (!dates) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/commande/catalog?debut=${encodeURIComponent(dates.debut)}&fin=${encodeURIComponent(dates.fin)}`,
        );
        const data = (await res.json()) as {
          ok: boolean;
          costumes?: {
            id: string;
            disponible: number;
            prix_location?: number;
            tranches_age?: string[];
            tranche_age?: string | null;
          }[];
        };
        if (cancelled || !data.ok) return;
        const map: AvailMap = {};
        for (const c of data.costumes ?? []) {
          map[c.id] = {
            disponible: c.disponible,
            prix: c.prix_location ?? 225,
            tranches_age: c.tranches_age,
            tranche_age: c.tranche_age,
          };
        }
        setAvail(map);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dates]);

  useEffect(() => {
    const onChange = () => refresh();
    window.addEventListener("commande-panier-changed", onChange);
    return () => window.removeEventListener("commande-panier-changed", onChange);
  }, [refresh]);

  if (!dates) {
    return <CommandeDateLock onLocked={setDates} />;
  }

  const lines = panier?.lines ?? [];
  const aligned =
    panier && panier.debut === dates.debut && panier.fin === dates.fin
      ? lines
      : [];

  const sousTotal = aligned.reduce((sum, line) => {
    const prix = avail[line.costumeId]?.prix ?? line.prix_location ?? 225;
    return sum + prix * line.quantite;
  }, 0);

  async function checkout(e: React.FormEvent) {
    e.preventDefault();
    if (!aligned.length || !dates) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/commande/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_nom: clientNom,
          client_adresse: clientAdresse,
          client_ville: clientVille,
          client_email: clientEmail,
          client_telephone: clientTelephone,
          site_web: siteWeb,
          debut: dates.debut,
          fin: dates.fin,
          lines: aligned.map((l) => ({
            costumeId: l.costumeId,
            quantite: l.quantite,
          })),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        numero?: string;
        lignes?: unknown;
        total?: number;
        debut?: string;
        fin?: string;
        client_nom?: string;
      };
      if (!res.ok || !data.ok || !data.numero) {
        setError(data.message ?? "Échec de la demande.");
        return;
      }
      sessionStorage.setItem(CONFIRMATION_STORAGE_KEY, JSON.stringify(data));
      clearPanier();
      refresh();
      router.push("/commande/confirmation");
    } catch {
      setError("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      title="Panier"
      description="Demande de location — un gestionnaire confirmera ensuite."
      actions={
        <Link href="/commande">
          <Button type="button" variant="secondary">
            ← Catalogue
          </Button>
        </Link>
      }
    >
      <CommandeDatesBanner
        dates={dates}
        onChanged={(next) => {
          clearPanier();
          setDates(next);
          setPanier(null);
        }}
      />

      {!aligned.length ? (
        <p className="text-sm text-zinc-500">
          Votre panier est vide.{" "}
          <Link href="/commande" className="underline">
            Parcourir le catalogue
          </Link>
        </p>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <ul className="space-y-3">
            {aligned.map((line) => {
              const max = avail[line.costumeId]?.disponible ?? line.quantite;
              const prix = avail[line.costumeId]?.prix ?? line.prix_location ?? 225;
              const ages = avail[line.costumeId];
              return (
                <li
                  key={line.costumeId}
                  className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
                >
                  <div className="flex gap-3">
                    <SafeImage
                      src={line.photo_url}
                      className="h-24 w-16 shrink-0 rounded object-contain bg-zinc-50 dark:bg-zinc-900"
                      fallback={
                        <div className="flex h-24 w-16 items-center justify-center rounded bg-zinc-100 text-[10px] text-zinc-400 dark:bg-zinc-900">
                          Aucune photo
                        </div>
                      }
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Link
                        href={`/commande/${line.costumeId}`}
                        className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
                      >
                        {line.nom}
                      </Link>
                      <AgeBadges
                        tranches={ages?.tranches_age ?? line.tranches_age}
                        single={ages?.tranche_age ?? line.tranche_age}
                        size="sm"
                      />
                      <p className="text-sm">{formatPrix(prix)}</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          className={qtyBtnClass}
                          onClick={() => {
                            setPanierLineQty(line.costumeId, line.quantite - 1, max);
                            refresh();
                          }}
                          aria-label="Diminuer"
                        >
                          <Minus className={qtyIconClass} strokeWidth={2.5} />
                        </Button>
                        <span className="min-w-8 text-center text-base font-semibold">
                          {line.quantite}
                        </span>
                        <Button
                          type="button"
                          variant="secondary"
                          className={qtyBtnClass}
                          disabled={line.quantite >= max}
                          onClick={() => {
                            setPanierLineQty(line.costumeId, line.quantite + 1, max);
                            refresh();
                          }}
                          aria-label="Augmenter"
                        >
                          <Plus className={qtyIconClass} strokeWidth={2.5} />
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-10 shrink-0 px-3"
                          disabled={max <= 0 || line.quantite >= max}
                          onClick={() => {
                            setPanierLineQty(line.costumeId, max, max);
                            refresh();
                          }}
                          aria-label="Quantité maximale disponible"
                        >
                          Max
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          className={`${qtyBtnClass} text-red-600`}
                          onClick={() => {
                            setPanierLineQty(line.costumeId, 0, max);
                            refresh();
                          }}
                          aria-label="Retirer"
                        >
                          <Trash2 className={qtyIconClass} strokeWidth={2.25} />
                        </Button>
                        <span className="ml-auto text-sm font-medium">
                          {formatPrix(prix * line.quantite)}
                        </span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <form
            onSubmit={checkout}
            className="h-fit space-y-4 rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Résumé
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-zinc-500">Costumes</dt>
                <dd className="font-medium">
                  {aligned.reduce((s, l) => s + l.quantite, 0)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 border-t border-zinc-200 pt-2 dark:border-zinc-800">
                <dt className="font-medium text-zinc-900 dark:text-zinc-50">
                  Total
                </dt>
                <dd className="text-lg font-semibold">{formatPrix(sousTotal)}</dd>
              </div>
            </dl>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Aucun paiement sur le site. La demande reste en attente jusqu’à la
              réponse d’un gestionnaire.
            </p>
            <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Coordonnées
              </h3>
              <Field label="Nom *">
                <TextInput
                  required
                  value={clientNom}
                  onChange={(e) => setClientNom(e.target.value)}
                  placeholder="Nom ou organisme"
                  autoComplete="name"
                />
              </Field>
              <Field label="Adresse *">
                <TextArea
                  required
                  value={clientAdresse}
                  onChange={(e) => setClientAdresse(e.target.value)}
                  placeholder="Adresse de livraison / facturation"
                  autoComplete="street-address"
                  className="min-h-20"
                />
              </Field>
              <Field label="Ville *">
                <TextInput
                  required
                  value={clientVille}
                  onChange={(e) => setClientVille(e.target.value)}
                  placeholder="Ex. Joliette (pour la parade)"
                  autoComplete="address-level2"
                />
              </Field>
              <Field label="Courriel *">
                <TextInput
                  required
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  autoComplete="email"
                />
              </Field>
              <Field label="Téléphone *">
                <TextInput
                  required
                  type="tel"
                  value={clientTelephone}
                  onChange={(e) => setClientTelephone(e.target.value)}
                  placeholder="514-555-0100"
                  autoComplete="tel"
                />
              </Field>
              <div className="hidden" aria-hidden="true">
                <label>
                  Site web
                  <input
                    tabIndex={-1}
                    autoComplete="off"
                    value={siteWeb}
                    onChange={(e) => setSiteWeb(e.target.value)}
                  />
                </label>
              </div>
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Envoi…" : "Envoyer la demande"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                clearPanier();
                refresh();
              }}
            >
              Vider le panier
            </Button>
          </form>
        </div>
      )}
    </PageShell>
  );
}
