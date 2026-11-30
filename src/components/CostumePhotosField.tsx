"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { ImagePlus, Star, Trash2, Upload } from "lucide-react";
import { SafeImage } from "@/components/SafeImage";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const ALLOWED = new Set(ACCEPT.split(","));
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PHOTOS = 8;

type Props = {
  existingUrls?: string[];
  coverUrl?: string | null;
};

type Pending = { id: string; file: File; preview: string };

/**
 * Multi-photo manager: keep/remove existing, add several, pick couverture.
 * Submits photo_keep[], photo_cover, and photos (File[]).
 */
export function CostumePhotosField({
  existingUrls = [],
  coverUrl = null,
}: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingInputRef = useRef<HTMLInputElement>(null);
  const [kept, setKept] = useState<string[]>(() =>
    existingUrls.filter(Boolean),
  );
  const [pending, setPending] = useState<Pending[]>([]);
  const [cover, setCover] = useState<string>(() => {
    if (coverUrl && existingUrls.includes(coverUrl)) return coverUrl;
    return existingUrls[0] ?? "";
  });
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const total = kept.length + pending.length;
  const slotsLeft = Math.max(0, MAX_PHOTOS - total);

  useEffect(() => {
    const el = pendingInputRef.current;
    if (!el) return;
    const dt = new DataTransfer();
    for (const p of pending) dt.items.add(p.file);
    el.files = dt.files;
  }, [pending]);

  function addFiles(list: FileList | File[] | null | undefined) {
    if (!list) return;
    const files = Array.from(list);
    const next: Pending[] = [];
    let err: string | null = null;
    for (const file of files) {
      if (kept.length + pending.length + next.length >= MAX_PHOTOS) {
        err = `Maximum ${MAX_PHOTOS} photos par costume.`;
        break;
      }
      if (!ALLOWED.has(file.type)) {
        err = "Format non supporté (JPEG, PNG, WebP ou GIF).";
        continue;
      }
      if (file.size > MAX_BYTES) {
        err = "Image trop lourde (max. 8 Mo).";
        continue;
      }
      next.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        preview: URL.createObjectURL(file),
      });
    }
    if (next.length) {
      setPending((prev) => {
        const merged = [...prev, ...next];
        setCover((c) => {
          if (c) return c;
          if (kept.length) return kept[0];
          return `__pending:0`;
        });
        return merged;
      });
    }
    setError(err);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    addFiles(e.target.files);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }

  function removeKept(url: string) {
    setKept((prev) => {
      const next = prev.filter((u) => u !== url);
      setCover((c) => {
        if (c !== url) return c;
        return next[0] ?? (pending[0] ? `__pending:0` : "");
      });
      return next;
    });
  }

  function removePending(id: string) {
    setPending((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      const removed = prev[idx];
      if (removed) URL.revokeObjectURL(removed.preview);
      const next = prev.filter((p) => p.id !== id);
      setCover((c) => {
        if (!c.startsWith("__pending:")) return c;
        const coverIdx = Number(c.slice("__pending:".length));
        if (!Number.isFinite(coverIdx)) return c;
        if (coverIdx === idx) {
          return kept[0] ?? (next[0] ? `__pending:0` : "");
        }
        if (coverIdx > idx) return `__pending:${coverIdx - 1}`;
        return c;
      });
      return next;
    });
  }

  return (
    <div className="space-y-4" data-testid="costume-photos-field">
      <div>
        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          Photos du costume
        </h3>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Plusieurs images (max. {MAX_PHOTOS}). Choisissez la{" "}
          <strong>couverture</strong> affichée dans les listes.
        </p>
      </div>

      {kept.length > 0 || pending.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {kept.map((url, i) => (
            <li
              key={url}
              className="flex gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"
            >
              <SafeImage
                src={url}
                className="h-20 w-20 shrink-0 rounded object-cover"
                fallback={
                  <div className="flex h-20 w-20 items-center justify-center rounded bg-zinc-100 text-[10px] text-zinc-400">
                    Photo
                  </div>
                }
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                  Photo {i + 1}
                </p>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                  <input
                    type="radio"
                    name="photo_cover"
                    value={url}
                    checked={cover === url}
                    onChange={() => setCover(url)}
                  />
                  <Star className="h-3.5 w-3.5" />
                  Couverture
                </label>
                <input type="hidden" name="photo_keep" value={url} />
                <button
                  type="button"
                  onClick={() => removeKept(url)}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
                >
                  <Trash2 className="h-3 w-3" />
                  Retirer
                </button>
              </div>
            </li>
          ))}
          {pending.map((item, i) => (
            <li
              key={item.id}
              className="flex gap-3 rounded-lg border border-dashed border-zinc-300 p-3 dark:border-zinc-600"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.preview}
                alt=""
                className="h-20 w-20 shrink-0 rounded object-cover"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-100">
                  {item.file.name}
                </p>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                  <input
                    type="radio"
                    name="photo_cover"
                    value={`__pending:${i}`}
                    checked={cover === `__pending:${i}`}
                    onChange={() => setCover(`__pending:${i}`)}
                  />
                  <Star className="h-3.5 w-3.5" />
                  Couverture
                </label>
                <button
                  type="button"
                  onClick={() => removePending(item.id)}
                  className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
                >
                  <Trash2 className="h-3 w-3" />
                  Retirer
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <input
        ref={pendingInputRef}
        type="file"
        name="photos"
        multiple
        accept={ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden
      />

      {slotsLeft > 0 ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragging(false);
          }}
          onDrop={onDrop}
          className={`flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-6 text-center ${
            dragging
              ? "border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-900"
              : "border-zinc-400 bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-950"
          }`}
        >
          <ImagePlus className="h-8 w-8 text-zinc-500" aria-hidden />
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
            Ajouter des photos ({slotsLeft} restante
            {slotsLeft > 1 ? "s" : ""})
          </span>
          <span className="text-xs text-zinc-500">
            Glisser-déposer ou parcourir · JPEG, PNG, WebP, GIF
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="mt-1 inline-flex h-9 items-center gap-2 rounded-md border border-zinc-300 bg-white px-3 text-sm font-medium dark:border-zinc-700 dark:bg-zinc-950"
          >
            <Upload className="h-4 w-4" />
            Parcourir…
          </button>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPT}
            multiple
            onChange={onInputChange}
            className="sr-only"
          />
        </div>
      ) : (
        <p className="text-sm text-zinc-500">
          Limite de {MAX_PHOTOS} photos atteinte.
        </p>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
