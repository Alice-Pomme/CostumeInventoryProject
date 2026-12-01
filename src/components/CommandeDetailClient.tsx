"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import { CommandeDateLock } from "@/components/CommandeDateLock";
import { CommandeDatesBanner } from "@/components/CommandeDatesBanner";
import { CostumePhotoGallery } from "@/components/CostumePhotoGallery";
import {
  formatTailles,
  formatTranchesAge,
} from "@/components/CostumeSizeFields";
import { DEFAULT_PRIX_LOCATION, formatPrix } from "@/lib/costume-size";
import { SafeImage } from "@/components/SafeImage";
import { Button, PageShell } from "@/components/ui";
import {
  panierCount,
  readPanier,
  upsertPanierLine,
} from "@/lib/commande-panier";
import {
  parseRentalDates,
  RENTAL_DATES_COOKIE,
  type RentalDates,
} from "@/lib/rental-dates";
import { costumePhotoUrls } from "@/lib/costume-photo-urls";

type PieceLink = {
  id: string;
  quantite_par_costume: number | null;
  ordre_habillage: number | null;
  notes: string | null;
  pieces: {
    id: string;
    nom: string;
    categorie: string | null;
    photo_url: string | null;
    stock_total: number | null;
  } | null;
};

type CostumeDetail = {
  id: string;
  nom: string;
  theme: string | null;
  description: string | null;
  photo_url: string | null;
  photo_urls: string[];
  tranche_age: string | null;
  tranches_age?: string[];
  tailles: string[];
  prix_location?: number;
  total: number;
  disponible: number;
};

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

export function CommandeDetailClient({
  costumeId,
  initialDates,
}: {
  costumeId: string;
  initialDates: RentalDates | null;
}) {
  const [dates, setDates] = useState<RentalDates | null>(initialDates);
  const [costume, setCostume] = useState<CostumeDetail | null>(null);
  const [pieces, setPieces] = useState<PieceLink[]>([]);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(Boolean(initialDates));
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [cartCount, setCartCount] = useState(0);

  const refreshCart = useCallback(() => {
    setCartCount(panierCount(readPanier()));
  }, []);

  const load = useCallback(
    async (d: RentalDates) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/commande/costumes/${costumeId}?debut=${encodeURIComponent(d.debut)}&fin=${encodeURIComponent(d.fin)}`,
        );
        const data = (await res.json()) as {
          ok: boolean;
          message?: string;
          costume?: CostumeDetail;
          pieces?: PieceLink[];
        };
        if (!res.ok || !data.ok || !data.costume) {
          setError(data.message ?? "Impossible de charger le costume.");
          setCostume(null);
          return;
        }
        setCostume(data.costume);
        setPieces(data.pieces ?? []);
        setQty((q) => Math.min(Math.max(1, q), Math.max(1, data.costume!.disponible || 1)));
      } catch {
        setError("Erreur réseau.");
        setCostume(null);
      } finally {
        setLoading(false);
      }
    },
    [costumeId],
  );

  useEffect(() => {
    if (!dates) {
      const fromCookie = readDatesFromCookie();
      if (fromCookie) setDates(fromCookie);
      return;
    }
    void load(dates);
  }, [dates, load]);

  useEffect(() => {
    refreshCart();
    const onChange = () => refreshCart();
    window.addEventListener("commande-panier-changed", onChange);
    return () => window.removeEventListener("commande-panier-changed", onChange);
  }, [refreshCart]);

  if (!dates) {
    return <CommandeDateLock onLocked={setDates} />;
  }

  const max = costume?.disponible ?? 0;
  const urls = costume
    ? costumePhotoUrls({
        photo_url: costume.photo_url,
        photo_urls: costume.photo_urls,
      })
    : [];

  function addToCart() {
    if (!costume || !dates || max <= 0) return;
    upsertPanierLine(
      dates,
      {
        costumeId: costume.id,
        nom: costume.nom,
        photo_url: costume.photo_url,
        quantite: qty,
        prix_location: costume.prix_location ?? DEFAULT_PRIX_LOCATION,
      },
      max,
    );
    setAdded(true);
    refreshCart();
    window.setTimeout(() => setAdded(false), 2000);
  }

  return (
    <PageShell
      title={costume?.nom ?? "Costume"}
      description="Détail et disponibilité pour votre période."
      actions={
        <div className="flex flex-wrap gap-2">
          <Link href="/commande">
            <Button type="button" variant="secondary">
              ← Catalogue
            </Button>
          </Link>
          <Link href="/commande/panier">
            <Button type="button" variant="secondary" className="gap-2">
              <ShoppingCart className="h-4 w-4" />
              Panier{cartCount > 0 ? ` (${cartCount})` : ""}
            </Button>
          </Link>
        </div>
      }
    >
      <CommandeDatesBanner dates={dates} onChanged={setDates} />

      {error ? (
        <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      ) : null}

      {loading || !costume ? (
        <p className="text-sm text-zinc-500">
          {loading ? "Chargement…" : "Costume introuvable."}
        </p>
      ) : (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="space-y-8">
            <CostumePhotoGallery
              urls={urls}
              coverUrl={costume.photo_url}
              size="lg"
            />

            <div className="space-y-2 text-sm text-zinc-700 dark:text-zinc-300">
              {formatTranchesAge(
                costume.tranches_age?.length
                  ? costume.tranches_age
                  : costume.tranche_age,
              ) ? (
                <p>
                  <span className="font-medium text-zinc-900 dark:text-zinc-50">
                    Tranches d’âge :{" "}
                  </span>
                  {formatTranchesAge(
                    costume.tranches_age?.length
                      ? costume.tranches_age
                      : costume.tranche_age,
                  )}
                </p>
              ) : null}
              {formatTailles(costume.tailles) ? (
                <p>
                  <span className="font-medium text-zinc-900 dark:text-zinc-50">
                    Tailles :{" "}
                  </span>
                  {formatTailles(costume.tailles)}
                </p>
              ) : null}
              <p>
                <span className="font-medium text-zinc-900 dark:text-zinc-50">
                  Prix :{" "}
                </span>
                {formatPrix(costume.prix_location ?? DEFAULT_PRIX_LOCATION)}
              </p>
              <p>
                <span className="font-medium text-zinc-900 dark:text-zinc-50">
                  Disponibles :{" "}
                </span>
                {costume.disponible}
                <span className="text-zinc-500"> / {costume.total}</span>
                <span className="text-zinc-500">
                  {" "}
                  pour la période sélectionnée
                </span>
              </p>
              {costume.theme ? (
                <p>
                  <span className="font-medium text-zinc-900 dark:text-zinc-50">
                    Thème :{" "}
                  </span>
                  {costume.theme}
                </p>
              ) : null}
            </div>

            {costume.description ? (
              <div>
                <h2 className="mb-2 text-base font-semibold text-zinc-900 dark:text-zinc-50">
                  Description
                </h2>
                <p className="whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-300">
                  {costume.description}
                </p>
              </div>
            ) : null}

            <div>
              <h2 className="mb-3 text-base font-semibold text-zinc-900 dark:text-zinc-50">
                Pièces du costume
              </h2>
              {!pieces.length ? (
                <p className="text-sm text-zinc-500">Aucune pièce liée.</p>
              ) : (
                <ul className="divide-y divide-zinc-200 border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                  {pieces.map((link) => {
                    const p = link.pieces;
                    return (
                      <li
                        key={link.id}
                        className="flex items-start gap-3 px-3 py-3"
                      >
                        <SafeImage
                          src={p?.photo_url}
                          className="h-14 w-14 shrink-0 rounded object-cover"
                          fallback={
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-zinc-100 text-[10px] text-zinc-400 dark:bg-zinc-900">
                              Photo
                            </div>
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-zinc-900 dark:text-zinc-50">
                            {p?.nom ?? "Pièce"}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {[
                              p?.categorie,
                              `× ${link.quantite_par_costume ?? 1}`,
                              p?.stock_total != null
                                ? `stock ${p.stock_total}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {link.notes ? (
                            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                              {link.notes}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <aside className="h-fit space-y-4 rounded-lg border border-zinc-200 bg-white p-5 lg:sticky lg:top-4 dark:border-zinc-800 dark:bg-zinc-950">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Quantité (max. {max})
            </p>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                className="h-10 w-10 p-0"
                disabled={qty <= 1 || max <= 0}
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Diminuer"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="min-w-8 text-center text-lg font-semibold">
                {max <= 0 ? 0 : qty}
              </span>
              <Button
                type="button"
                variant="secondary"
                className="h-10 w-10 p-0"
                disabled={qty >= max || max <= 0}
                onClick={() => setQty((q) => Math.min(max, q + 1))}
                aria-label="Augmenter"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <Button
              type="button"
              className="w-full gap-2"
              disabled={max <= 0}
              onClick={addToCart}
            >
              <ShoppingCart className="h-4 w-4" />
              {max <= 0 ? "Indisponible" : "Ajouter au panier"}
            </Button>
            {added ? (
              <p className="text-sm text-emerald-700 dark:text-emerald-300">
                Ajouté au panier.
              </p>
            ) : null}
            {max <= 0 ? (
              <p className="text-sm text-amber-800 dark:text-amber-200">
                Aucun exemplaire disponible pour ces dates.
              </p>
            ) : null}
          </aside>
        </div>
      )}
    </PageShell>
  );
}
