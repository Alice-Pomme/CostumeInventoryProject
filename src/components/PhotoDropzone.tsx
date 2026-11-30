"use client";

import { useId, useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { ImagePlus, Upload, X } from "lucide-react";
import { safeImageSrc } from "@/lib/safe-image-url";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const ALLOWED = new Set(ACCEPT.split(","));
const MAX_BYTES = 8 * 1024 * 1024;

type Props = {
  name?: string;
  existingUrl?: string | null;
  required?: boolean;
};

/**
 * Dedicated photo control: drag/drop zone + visible Parcourir button.
 * Do not wrap this in <Field>/<label> — it already uses its own label.
 */
export function PhotoDropzone({
  name = "photo",
  existingUrl = null,
  required = false,
}: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  function clearFile() {
    setPreview(null);
    setFileName(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function applyFile(file: File | null | undefined) {
    if (!file) {
      clearFile();
      return;
    }
    if (!ALLOWED.has(file.type)) {
      setError("Choisissez une image (JPEG, PNG, WebP ou GIF).");
      clearFile();
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Image trop lourde (max. 8 Mo).");
      clearFile();
      return;
    }
    setError(null);
    setFileName(file.name);
    const url = URL.createObjectURL(file);
    setPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    if (inputRef.current) {
      const dt = new DataTransfer();
      dt.items.add(file);
      inputRef.current.files = dt.files;
    }
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    applyFile(e.target.files?.[0]);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    applyFile(e.dataTransfer.files?.[0]);
  }

  const shown = preview || safeImageSrc(existingUrl);

  return (
    <div className="space-y-3" data-photo-dropzone="true">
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
        className={`flex min-h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition ${
          dragging
            ? "border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-900"
            : "border-zinc-400 bg-zinc-50 hover:border-zinc-700 dark:border-zinc-600 dark:bg-zinc-950 dark:hover:border-zinc-300"
        }`}
        aria-label="Zone de dépôt photo"
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown}
            alt=""
            className="max-h-40 w-auto rounded object-contain"
          />
        ) : (
          <ImagePlus className="h-10 w-10 text-zinc-500" aria-hidden />
        )}
        <span className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
          {fileName
            ? fileName
            : shown
              ? "Remplacer la photo"
              : "Glisser-déposer une photo ici"}
        </span>
        <span className="text-sm text-zinc-600 dark:text-zinc-400">
          JPEG, PNG, WebP ou GIF · max. 8 Mo
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50 dark:hover:bg-zinc-900"
        >
          <Upload className="h-4 w-4" />
          Parcourir…
        </button>
        {preview ? (
          <button
            type="button"
            onClick={clearFile}
            className="inline-flex items-center gap-1 text-sm text-zinc-600 underline-offset-2 hover:underline dark:text-zinc-400"
          >
            <X className="h-3.5 w-3.5" />
            Retirer
          </button>
        ) : null}
        <input
          ref={inputRef}
          id={inputId}
          name={fileName ? name : undefined}
          type="file"
          accept={ACCEPT}
          required={required && !existingUrl && !fileName}
          onChange={onInputChange}
          className="block w-full max-w-md text-sm text-zinc-700 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white dark:text-zinc-200 dark:file:bg-zinc-100 dark:file:text-zinc-900"
        />
      </div>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
