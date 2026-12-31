"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { CategorieCombobox } from "@/components/CategorieCombobox";
import { PhotoDropzone } from "@/components/PhotoDropzone";
import { SafeImage } from "@/components/SafeImage";
import { Button, Field, TextArea, TextInput } from "@/components/ui";

type PieceRow = {
  id: string;
  nom: string;
  categorie: string | null;
  couleur: string | null;
  stock_total: number;
  notes: string | null;
  photo_url?: string | null;
};

type ListResponse = {
  ok?: boolean;
  pieces?: PieceRow[];
  categories?: string[];
  error?: string | null;
  message?: string | null;
  host?: string | null;
};

/**
 * Loads / saves via /api/pieces so identity is read from the web Request
 * (gate-injected). RSC headers() was returning missing_header on the host.
 */
export function PiecesClient() {
  const [pieces, setPieces] = useState<PieceRow[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [host, setHost] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [formKey, setFormKey] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/pieces", {
        cache: "no-store",
        credentials: "same-origin",
      });
      const body = (await res.json()) as ListResponse;
      setHost(typeof body.host === "string" ? body.host : null);
      const nextPieces = Array.isArray(body.pieces) ? body.pieces : [];
      setPieces(nextPieces);
      setCategories(
        Array.isArray(body.categories)
          ? body.categories
          : [
              ...new Set(
                nextPieces
                  .map((p) => (p.categorie ?? "").trim())
                  .filter(Boolean),
              ),
            ].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" })),
      );
      if (body.ok) {
        setLoadError(null);
      } else {
        setLoadError(
          body.message ||
            (res.status === 401
              ? "Connexion gestionnaire requise."
              : "Impossible de charger les données depuis Supabase."),
        );
      }
    } catch {
      setPieces([]);
      setLoadError("Impossible de joindre l’API pièces.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await refresh();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  function onSubmit(formData: FormData) {
    setSaveError(null);
    startTransition(async () => {
      try {
        const res = await fetch("/api/pieces", {
          method: "POST",
          body: formData,
          credentials: "same-origin",
        });
        const body = (await res.json()) as {
          ok?: boolean;
          message?: string;
          warning?: string;
          piece?: PieceRow;
        };
        if (!body.ok) {
          setSaveError(body.message || "Échec de l’enregistrement.");
          return;
        }
        setFormKey((k) => k + 1);
        if (body.warning) setSaveError(body.warning);
        await refresh();
      } catch {
        setSaveError("Impossible d’enregistrer la pièce.");
      }
    });
  }

  const alert = loadError || saveError;

  return (
    <div className="space-y-10">
      {alert ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {alert}
          {host ? (
            <>
              {" "}
              Projet lié : <code className="text-xs">{host}</code>.
            </>
          ) : null}{" "}
          Vous pouvez aussi gérer les lignes dans Supabase → Table Editor →{" "}
          <code className="text-xs">pieces</code>.
        </p>
      ) : host ? (
        <p className="text-xs text-zinc-500">
          Connecté à <code>{host}</code>
        </p>
      ) : null}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Nouvelle pièce
        </h2>
        <form
          key={formKey}
          action={onSubmit}
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Nom *">
            <TextInput
              name="nom"
              required
              placeholder="Ex. Chemise blanche"
              autoComplete="off"
            />
          </Field>
          <div className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Catégorie
            </span>
            <CategorieCombobox options={categories} placeholder="Ex. Haut" />
          </div>
          <Field label="Couleur">
            <TextInput
              name="couleur"
              placeholder="Ex. bleu pâle"
              autoComplete="off"
            />
          </Field>
          <Field label="Stock total">
            <TextInput
              name="stock_total"
              type="number"
              min={0}
              defaultValue={0}
            />
          </Field>
          <div
            className="sm:col-span-2 space-y-2 rounded-lg border-2 border-zinc-300 bg-white p-4 dark:border-zinc-600 dark:bg-zinc-950"
            data-testid="nouvelle-piece-photo"
            id="nouvelle-piece-photo"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Photo de la pièce
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Champ dédié — glisser-déposer, Parcourir…, ou choisir un fichier
              ci-dessous (optionnel).
            </p>
            <PhotoDropzone required={false} />
          </div>
          <div className="sm:col-span-2">
            <Field label="Notes">
              <TextArea name="notes" placeholder="Notes optionnelles" />
            </Field>
          </div>
          <div className="flex items-end sm:col-span-2">
            <Button type="submit" disabled={pending}>
              <Plus className="mr-1.5 h-4 w-4" />
              {pending ? "Enregistrement…" : "Enregistrer la pièce"}
            </Button>
          </div>
        </form>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">
          Liste ({loading ? "…" : pieces.length})
        </h2>
        {loading ? (
          <p className="text-sm text-zinc-500">Chargement…</p>
        ) : pieces.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Aucune pièce pour le moment.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {pieces.map((piece) => (
              <li key={piece.id}>
                <Link
                  href={`/pieces/${piece.id}`}
                  className="flex items-center gap-3 py-3 transition hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                >
                  <SafeImage
                    src={piece.photo_url}
                    alt=""
                    className="h-16 w-16 shrink-0 rounded object-cover"
                    fallback={
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded bg-zinc-100 text-center text-[10px] leading-tight text-zinc-400 dark:bg-zinc-900">
                        Aucune photo
                      </div>
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-zinc-900 dark:text-zinc-50">
                      {piece.nom}
                    </p>
                    <p className="text-sm text-zinc-500">
                      {piece.categorie || "Sans catégorie"}
                      {piece.couleur ? ` · ${piece.couleur}` : ""}
                      {` · stock ${piece.stock_total}`}
                      {piece.notes ? ` · ${piece.notes.slice(0, 80)}` : ""}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
