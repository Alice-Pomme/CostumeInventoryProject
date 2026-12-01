"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { CommandeDateLock } from "@/components/CommandeDateLock";
import { CommandeDatesBanner } from "@/components/CommandeDatesBanner";
import { SafeImage } from "@/components/SafeImage";
import { Button, Field, PageShell, TextInput } from "@/components/ui";
import {
  clearPanier,
  readPanier,
  setPanierLineQty,
  type PanierState,
} from "@/lib/commande-panier";
import {
  parseRentalDates,
  RENTAL_DATES_COOKIE,
  type RentalDates,
} from "@/lib/rental-dates";

type AvailMap = Record<string, number>;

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const refresh = useCallback(() => {
    const p = readPanier();
    setPanier(p);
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
          costumes?: { id: string; disponible: number }[];
        };
        if (cancelled || !data.ok) return;
        const map: AvailMap = {};
        for (const c of data.costumes ?? []) map[c.id] = c.disponible;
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

  async function checkout(e: React.FormEvent) {
    e.preventDefault();
    if (!aligned.length || !dates) return;
    setBusy(true);
    setError(null);
    setWarning(null);
    try {
      const res = await fetch("/api/commande/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_nom: clientNom,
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
        primary_id?: string;
        warning?: string;
      };
      if (!res.ok || !data.ok || !data.primary_id) {
        setError(data.message ?? "Échec de la commande.");
        return;
      }
      clearPanier();
      if (data.warning) setWarning(data.warning);
      router.push(`/commandes/${data.primary_id}`);
    } catch {
      setError("Erreur réseau.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      title="Panier"
      description="Vérifiez les quantités puis validez la commande."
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
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
          <ul className="divide-y divide-zinc-200 border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {aligned.map((line) => {
              const max = avail[line.costumeId] ?? line.quantite;
              return (
                <li
                  key={line.costumeId}
                  className="flex flex-wrap items-center gap-4 px-4 py-4"
                >
                  <SafeImage
                    src={line.photo_url}
                    className="h-16 w-16 rounded object-cover"
                    fallback={
                      <div className="flex h-16 w-16 items-center justify-center rounded bg-zinc-100 text-[10px] text-zinc-400 dark:bg-zinc-900">
                        Photo
                      </div>
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/commande/${line.costumeId}`}
                      className="font-medium text-zinc-900 hover:underline dark:text-zinc-50"
                    >
                      {line.nom}
                    </Link>
                    <p className="text-xs text-zinc-500">
                      Max. {max} pour ces dates
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-8 w-8 p-0"
                      onClick={() => {
                        setPanierLineQty(
                          line.costumeId,
                          line.quantite - 1,
                          max,
                        );
                        refresh();
                      }}
                      aria-label="Diminuer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <span className="min-w-6 text-center text-sm font-semibold">
                      {line.quantite}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-8 w-8 p-0"
                      disabled={line.quantite >= max}
                      onClick={() => {
                        setPanierLineQty(
                          line.costumeId,
                          line.quantite + 1,
                          max,
                        );
                        refresh();
                      }}
                      aria-label="Augmenter"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-8 w-8 p-0 text-red-600"
                      onClick={() => {
                        setPanierLineQty(line.costumeId, 0, max);
                        refresh();
                      }}
                      aria-label="Retirer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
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
              Finaliser
            </h2>
            <Field label="Nom du client">
              <TextInput
                required
                value={clientNom}
                onChange={(e) => setClientNom(e.target.value)}
                placeholder="Nom ou organisme"
              />
            </Field>
            <p className="text-xs text-zinc-500">
              La commande sera créée en brouillon pour{" "}
              {aligned.reduce((s, l) => s + l.quantite, 0)} costume
              {aligned.reduce((s, l) => s + l.quantite, 0) > 1 ? "s" : ""}.
            </p>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            {warning ? (
              <p className="text-sm text-amber-800 dark:text-amber-200">
                {warning}
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Envoi…" : "Valider la commande"}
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
