"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ShoppingCart } from "lucide-react";
import { AgeBadges } from "@/components/AgeBadges";
import { CommandeDateLock } from "@/components/CommandeDateLock";
import { CommandeDatesBanner } from "@/components/CommandeDatesBanner";
import { formatPrix, formatTaillesClient, tranchesAgeFromRow } from "@/lib/costume-size";
import {
  groupCostumesByCategory,
  matchesCostumeSearch,
} from "@/lib/costume-groups";
import { SafeImage } from "@/components/SafeImage";
import { Button, PageShell, Select, TextInput } from "@/components/ui";
import {
  panierCount,
  readPanier,
  type PanierState,
} from "@/lib/commande-panier";
import {
  parseRentalDates,
  RENTAL_DATES_COOKIE,
  type RentalDates,
} from "@/lib/rental-dates";

type CatalogItem = {
  id: string;
  nom: string;
  theme: string | null;
  categorie?: string | null;
  photo_url: string | null;
  description: string | null;
  tranche_age: string | null;
  tranches_age?: string[];
  tailles: string[];
  prix_location?: number;
  total: number;
  disponible: number;
};

const AGE_FILTERS = [
  { value: "", label: "Tous les âges" },
  { value: "enfant", label: "Enfants" },
  { value: "adolescent", label: "Ados" },
  { value: "adulte", label: "Adultes" },
] as const;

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

export function CommandeCatalogClient({
  initialDates,
}: {
  initialDates: RentalDates | null;
}) {
  const [dates, setDates] = useState<RentalDates | null>(initialDates);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(Boolean(initialDates));
  const [error, setError] = useState<string | null>(null);
  const [panier, setPanier] = useState<PanierState | null>(null);
  const [search, setSearch] = useState("");
  const [theme, setTheme] = useState("");
  const [age, setAge] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);

  const refreshPanier = useCallback(() => {
    setPanier(readPanier());
  }, []);

  const loadCatalog = useCallback(async (d: RentalDates) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/commande/catalog?debut=${encodeURIComponent(d.debut)}&fin=${encodeURIComponent(d.fin)}`,
      );
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        costumes?: CatalogItem[];
        warnings?: string[];
      };
      if (!res.ok || !data.ok) {
        setError(data.message ?? "Impossible de charger le catalogue.");
        setItems([]);
        return;
      }
      setItems(data.costumes ?? []);
      setWarnings(data.warnings ?? []);
    } catch {
      setError("Erreur réseau.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!dates) {
      const fromCookie = readDatesFromCookie();
      if (fromCookie) setDates(fromCookie);
      return;
    }
    void loadCatalog(dates);
  }, [dates, loadCatalog]);

  useEffect(() => {
    refreshPanier();
    const onChange = () => refreshPanier();
    window.addEventListener("commande-panier-changed", onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener("commande-panier-changed", onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [refreshPanier]);

  const themes = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      const value = (item.theme ?? "").trim();
      if (value) set.add(value);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
  }, [items]);

  if (!dates) {
    return <CommandeDateLock onLocked={setDates} />;
  }

  const count = panierCount(panier);
  const filtered = items.filter((c) => {
    if (!matchesCostumeSearch(c, search)) return false;
    if (theme && (c.theme ?? "").trim() !== theme) return false;
    if (age) {
      const ages = tranchesAgeFromRow({
        tranches_age: c.tranches_age,
        tranche_age: c.tranche_age,
      });
      if (!ages.includes(age)) return false;
    }
    if (availableOnly && c.disponible <= 0) return false;
    return true;
  });
  const grouped = groupCostumesByCategory(filtered);

  return (
    <PageShell
      title="Catalogue"
      description="Choisissez vos costumes pour la période sélectionnée."
      actions={
        <Link href="/commande/panier">
          <Button type="button" variant="secondary" className="gap-2">
            <ShoppingCart className="h-4 w-4" aria-hidden />
            Panier ({count})
          </Button>
        </Link>
      }
    >
      <CommandeDatesBanner
        dates={dates}
        onChanged={(next) => {
          setDates(next);
        }}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="sr-only" htmlFor="commande-search">
          Rechercher des costumes
        </label>
        <TextInput
          id="commande-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un costume…"
          autoComplete="off"
        />
        <Select
          aria-label="Filtrer par thème"
          value={theme}
          onChange={(e) => setTheme(e.target.value)}
        >
          <option value="">Tous les thèmes</option>
          {themes.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filtrer par âge"
          value={age}
          onChange={(e) => setAge(e.target.value)}
        >
          {AGE_FILTERS.map((option) => (
            <option key={option.value || "all"} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={availableOnly}
            onChange={(e) => setAvailableOnly(e.target.checked)}
          />
          Disponibles seulement
        </label>
      </div>

      {warnings.map((w) => (
        <p
          key={w}
          className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100"
        >
          {w}
        </p>
      ))}

      {error ? (
        <p className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-100">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-zinc-500">Chargement du catalogue…</p>
      ) : !items.length ? (
        <p className="text-sm text-zinc-500">Aucun costume dans le catalogue.</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-zinc-500">
          Aucun costume ne correspond à ces filtres.
        </p>
      ) : (
        <div className="space-y-10">
          {grouped.map((group) => (
            <section key={group.category}>
              <h2 className="mb-4 border-b border-zinc-200 pb-2 text-xl font-semibold text-zinc-900 dark:border-zinc-800 dark:text-zinc-50">
                {group.category}
              </h2>
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((item) => {
                  const prix =
                    item.prix_location != null
                      ? formatPrix(item.prix_location)
                      : "";
                  return (
                    <li key={item.id}>
                      <Link
                        href={`/commande/${item.id}`}
                        className="group block focus:outline-none"
                      >
                        <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white transition group-hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:group-hover:border-zinc-600">
                          <div className="relative bg-zinc-100 dark:bg-zinc-900">
                            <SafeImage
                              src={item.photo_url}
                              className="aspect-[3/4] w-full object-contain"
                              fallback={
                                <div className="flex aspect-[3/4] w-full items-center justify-center text-sm text-zinc-400">
                                  Aucune photo
                                </div>
                              }
                            />
                            <div className="absolute left-2 top-2 right-2">
                              <AgeBadges
                                tranches={item.tranches_age}
                                single={item.tranche_age}
                                size="lg"
                              />
                            </div>
                          </div>
                          <div className="space-y-1 p-4">
                            <h3 className="text-base font-semibold text-zinc-900 group-hover:underline dark:text-zinc-50">
                              {item.nom}
                            </h3>
                            {item.theme ? (
                              <p className="text-xs text-zinc-500">
                                {item.theme}
                              </p>
                            ) : null}
                            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                              {item.disponible} disponible
                              {item.disponible > 1 ? "s" : ""}
                              <span className="font-normal text-zinc-500">
                                {" "}
                                / {item.total}
                              </span>
                            </p>
                            {prix ? (
                              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                                {prix}
                              </p>
                            ) : null}
                            <p className="text-xs text-zinc-500">
                              {formatTaillesClient(item.tailles)}
                            </p>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PageShell>
  );
}
