"use client";

import { useEffect, useMemo, useState } from "react";
import { TextInput } from "@/components/ui";

export type PiecePickOption = {
  id: string;
  nom: string;
  categorie: string | null;
};

type Props = {
  pieces: PiecePickOption[];
  /** checkbox name for multi-select create form */
  name?: string;
  /** single select: controlled value + onChange */
  mode?: "multi" | "single";
  value?: string;
  onChange?: (pieceId: string) => void;
  /** Notify parent when a piece is created via Enter */
  onPieceCreated?: (piece: PiecePickOption) => void;
  emptyLabel?: string;
  allowQuickCreate?: boolean;
};

/**
 * Type-to-search pieces with optional category filter.
 * Enter on the search field creates a name-only pièce when missing.
 */
export function PieceSearchPicker({
  pieces,
  name = "piece_ids",
  mode = "multi",
  value = "",
  onChange,
  onPieceCreated,
  emptyLabel = "Aucune pièce ne correspond.",
  allowQuickCreate = true,
}: Props) {
  const [localPieces, setLocalPieces] = useState(pieces);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    setLocalPieces((prev) => {
      const byId = new Map(prev.map((p) => [p.id, p]));
      for (const p of pieces) byId.set(p.id, p);
      return [...byId.values()].sort((a, b) =>
        a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }),
      );
    });
  }, [pieces]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of localPieces) {
      const c = (p.categorie ?? "").trim();
      if (c) set.add(c);
    }
    return [...set].sort((a, b) =>
      a.localeCompare(b, "fr", { sensitivity: "base" }),
    );
  }, [localPieces]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cat = category.trim().toLowerCase();
    return localPieces.filter((p) => {
      if (cat) {
        const pc = (p.categorie ?? "").trim().toLowerCase();
        if (pc !== cat) return false;
      }
      if (!q) return true;
      const hay = `${p.nom} ${p.categorie ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [localPieces, query, category]);

  function toggleSelected(id: string, checked: boolean) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function selectPiece(piece: PiecePickOption) {
    if (mode === "multi") {
      toggleSelected(piece.id, true);
    } else {
      onChange?.(piece.id);
    }
  }

  async function quickCreateFromQuery() {
    const nom = query.trim();
    if (!nom || !allowQuickCreate || creating) return;

    const existing = localPieces.find(
      (p) => p.nom.trim().toLowerCase() === nom.toLowerCase(),
    );
    if (existing) {
      selectPiece(existing);
      setCreateError(null);
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const fd = new FormData();
      fd.set("nom", nom);
      const res = await fetch("/api/pieces", { method: "POST", body: fd });
      const data = (await res.json()) as {
        ok?: boolean;
        piece?: { id: string; nom: string; categorie?: string | null };
        message?: string;
      };
      if (!res.ok || !data.piece?.id) {
        setCreateError(data.message ?? "Impossible de créer la pièce.");
        return;
      }
      const created: PiecePickOption = {
        id: String(data.piece.id),
        nom: String(data.piece.nom ?? nom),
        categorie:
          typeof data.piece.categorie === "string"
            ? data.piece.categorie
            : null,
      };
      setLocalPieces((prev) =>
        [...prev, created].sort((a, b) =>
          a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }),
        ),
      );
      selectPiece(created);
      onPieceCreated?.(created);
      setQuery("");
    } catch {
      setCreateError("Erreur réseau.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-3" data-testid="piece-search-picker">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Rechercher
          </span>
          <TextInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void quickCreateFromQuery();
              }
            }}
            placeholder="Nom de pièce… (Entrée = créer)"
            autoComplete="off"
            disabled={creating}
          />
        </div>
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">
            Catégorie
          </span>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
          >
            <option value="">Toutes les catégories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {allowQuickCreate ? (
        <p className="text-xs text-zinc-500">
          Tapez un nom puis Entrée pour créer une pièce (nom seulement) et la
          sélectionner tout de suite. Complétez les détails plus tard dans
          Pièces.
        </p>
      ) : null}

      {createError ? (
        <p className="text-sm text-red-600">{createError}</p>
      ) : null}
      {creating ? (
        <p className="text-sm text-zinc-500">Création de la pièce…</p>
      ) : null}

      {mode === "multi"
        ? [...selectedIds].map((id) => (
            <input key={id} type="hidden" name={name} value={id} />
          ))
        : null}

      {filtered.length === 0 ? (
        <p className="text-sm text-zinc-500">
          {query.trim() && allowQuickCreate
            ? `Aucune pièce « ${query.trim()} ». Appuyez sur Entrée pour la créer.`
            : emptyLabel}
        </p>
      ) : mode === "multi" ? (
        <ul className="max-h-56 space-y-2 overflow-auto rounded-md border border-zinc-200 p-3 dark:border-zinc-700">
          {filtered.map((p) => {
            const checked = selectedIds.has(p.id);
            return (
              <li key={p.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => toggleSelected(p.id, e.target.checked)}
                  id={`pick-${p.id}`}
                  className="h-4 w-4"
                />
                <label htmlFor={`pick-${p.id}`} className="cursor-pointer">
                  {p.nom}
                  {p.categorie ? (
                    <span className="text-zinc-500"> ({p.categorie})</span>
                  ) : null}
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="max-h-56 space-y-1 overflow-auto rounded-md border border-zinc-200 dark:border-zinc-700">
          {filtered.map((p) => {
            const selected = value === p.id;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onChange?.(p.id)}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${
                    selected
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-900"
                  }`}
                >
                  <span>{p.nom}</span>
                  {p.categorie ? (
                    <span
                      className={`text-xs ${selected ? "opacity-80" : "text-zinc-500"}`}
                    >
                      {p.categorie}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {mode === "single" ? (
        <input type="hidden" name="piece_id" value={value} required={Boolean(value)} />
      ) : null}
      <p className="text-xs text-zinc-500">
        {filtered.length} / {localPieces.length} pièce
        {localPieces.length > 1 ? "s" : ""}
        {mode === "multi" && selectedIds.size > 0
          ? ` · ${selectedIds.size} sélectionnée${selectedIds.size > 1 ? "s" : ""}`
          : ""}
      </p>
    </div>
  );
}
