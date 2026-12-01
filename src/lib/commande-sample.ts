/** Sample catalog used when Supabase secrets are unset (local / preview). */

export const SAMPLE_COSTUMES = [
  {
    id: "sample-soldat",
    nom: "Costume Soldat à paillettes",
    theme: "Parade",
    photo_url: null as string | null,
    photo_urls: [] as string[],
    description:
      "Costume de soldat de bois scintillant — idéal pour les parades et spectacles.",
    tranche_age: "adulte",
    tailles: ["S", "M", "L"],
    total: 12,
    disponible: 12,
    reserved: 0,
  },
  {
    id: "sample-fee",
    nom: "Costume Fée papillon",
    theme: "Féerie",
    photo_url: null as string | null,
    photo_urls: [] as string[],
    description: "Ailes et robe légères pour les scènes de forêt enchantée.",
    tranche_age: "enfant",
    tailles: ["XS", "S"],
    total: 6,
    disponible: 4,
    reserved: 2,
  },
  {
    id: "sample-prince",
    nom: "Costume Prince du Pôle Nord",
    theme: "Hiver",
    photo_url: null as string | null,
    photo_urls: [] as string[],
    description: "Manteau royal et accessoires pour tableaux hivernaux.",
    tranche_age: "adolescent",
    tailles: ["M", "L", "XL"],
    total: 3,
    disponible: 3,
    reserved: 0,
  },
] as const;

export const SAMPLE_PIECES = [
  {
    id: "sp1",
    quantite_par_costume: 1,
    ordre_habillage: 1,
    notes: "Enfiler en premier",
    pieces: {
      id: "p1",
      nom: "Veste principale",
      categorie: "Haut",
      photo_url: null as string | null,
      stock_total: 12,
    },
  },
  {
    id: "sp2",
    quantite_par_costume: 1,
    ordre_habillage: 2,
    notes: null as string | null,
    pieces: {
      id: "p2",
      nom: "Pantalon assorti",
      categorie: "Bas",
      photo_url: null as string | null,
      stock_total: 12,
    },
  },
  {
    id: "sp3",
    quantite_par_costume: 1,
    ordre_habillage: 3,
    notes: "Accessoire fragile",
    pieces: {
      id: "p3",
      nom: "Chapeau / coiffe",
      categorie: "Accessoire",
      photo_url: null as string | null,
      stock_total: 10,
    },
  },
];
