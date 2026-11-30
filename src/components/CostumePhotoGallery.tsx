"use client";

import { SafeImage } from "@/components/SafeImage";

type Props = {
  urls: string[];
  coverUrl?: string | null;
  /** Larger tiles for print/detail */
  size?: "md" | "lg";
};

/** Show all costume photos; cover first when present. */
export function CostumePhotoGallery({
  urls,
  coverUrl = null,
  size = "md",
}: Props) {
  const ordered = (() => {
    const unique = [...new Set(urls.filter(Boolean))];
    if (!coverUrl || !unique.includes(coverUrl)) return unique;
    return [coverUrl, ...unique.filter((u) => u !== coverUrl)];
  })();

  if (ordered.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded bg-zinc-100 text-sm text-zinc-400 dark:bg-zinc-900 ${
          size === "lg" ? "h-40 w-40" : "h-24 w-24"
        }`}
      >
        Photo
      </div>
    );
  }

  const tile =
    size === "lg"
      ? "h-40 w-40 sm:h-48 sm:w-48"
      : "h-28 w-28 sm:h-32 sm:w-32";

  return (
    <ul className="flex flex-wrap gap-3">
      {ordered.map((url, i) => (
        <li key={url} className="relative">
          <SafeImage
            src={url}
            className={`${tile} rounded object-cover`}
            fallback={
              <div
                className={`flex ${tile} items-center justify-center rounded bg-zinc-100 text-[10px] text-zinc-400 dark:bg-zinc-900`}
              >
                Photo
              </div>
            }
          />
          {coverUrl === url || (!coverUrl && i === 0) ? (
            <span className="absolute left-1 top-1 rounded bg-zinc-900/80 px-1.5 py-0.5 text-[10px] font-medium text-white">
              Couverture
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
