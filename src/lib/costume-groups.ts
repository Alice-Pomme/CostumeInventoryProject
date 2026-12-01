/** Group costumes by categorie (fall back to theme / Sans catégorie). */

export function costumeCategoryLabel(item: {
  categorie?: string | null;
  theme?: string | null;
}): string {
  const cat = (item.categorie ?? "").trim();
  if (cat) return cat;
  const theme = (item.theme ?? "").trim();
  if (theme) return theme;
  return "Sans catégorie";
}

export function groupCostumesByCategory<
  T extends { nom: string; categorie?: string | null; theme?: string | null },
>(items: T[]): Array<{ category: string; items: T[] }> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = costumeCategoryLabel(item);
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => {
      if (a === "Sans catégorie") return 1;
      if (b === "Sans catégorie") return -1;
      return a.localeCompare(b, "fr", { sensitivity: "base" });
    })
    .map(([category, groupItems]) => ({
      category,
      items: [...groupItems].sort((x, y) =>
        x.nom.localeCompare(y.nom, "fr", { sensitivity: "base" }),
      ),
    }));
}

export function matchesCostumeSearch(
  item: {
    nom: string;
    theme?: string | null;
    categorie?: string | null;
    description?: string | null;
  },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const words = q.split(/\s+/).filter(Boolean);
  const hay = [
    item.nom,
    item.theme ?? "",
    item.categorie ?? "",
    item.description ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return words.every((w) => hay.includes(w));
}
