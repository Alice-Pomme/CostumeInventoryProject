/** Sample catalog used when Supabase secrets are unset (local / preview). */

export const SAMPLE_COSTUMES = [
  {
    id: "sample-soldat",
    nom: "Costume Soldat à paillettes",
    theme: "Parade",
    categorie: "Parade et spectacles",
    photo_url:
      "https://images.unsplash.com/photo-1508807526345-15e9b5f4eaff?auto=format&fit=crop&w=400&h=400&q=80",
    photo_urls: [
      "https://images.unsplash.com/photo-1508807526345-15e9b5f4eaff?auto=format&fit=crop&w=400&h=400&q=80",
    ],
    description:
      "Costume de soldat de bois scintillant — idéal pour les parades et spectacles.",
    tranche_age: "adulte",
    tranches_age: ["adolescent", "adulte"],
    tailles: ["S", "M", "L"],
    prix_location: 225,
    total: 12,
    disponible: 12,
    reserved: 0,
  },
  {
    id: "sample-fee",
    nom: "Costume Fée papillon",
    theme: "Féerie",
    categorie: "Princesses, Fées et Royauté",
    photo_url:
      "https://images.unsplash.com/photo-1518895949257-7621c3c786d7?auto=format&fit=crop&w=400&h=400&q=80",
    photo_urls: [
      "https://images.unsplash.com/photo-1518895949257-7621c3c786d7?auto=format&fit=crop&w=400&h=400&q=80",
    ],
    description: "Ailes et robe légères pour les scènes de forêt enchantée.",
    tranche_age: "enfant",
    tranches_age: ["enfant"],
    tailles: ["XS", "S"],
    prix_location: 225,
    total: 6,
    disponible: 4,
    reserved: 2,
  },
  {
    id: "sample-prince",
    nom: "Costume Prince du Pôle Nord",
    theme: "Hiver",
    categorie: "Princesses, Fées et Royauté",
    photo_url:
      "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=400&h=400&q=80",
    photo_urls: [
      "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=400&h=400&q=80",
    ],
    description: "Manteau royal et accessoires pour tableaux hivernaux.",
    tranche_age: "adolescent",
    tranches_age: ["adolescent", "adulte"],
    tailles: ["M", "L", "XL"],
    prix_location: 225,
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

export const SAMPLE_COMMANDES = [
  {
    id: "sample-cmd-1",
    client_nom: "École du Plateau",
    client_adresse: "123 rue du Plateau, Montréal (QC) H2H 1A1",
    client_email: "location@ecoleduplateau.example",
    client_telephone: "514-555-0142",
    date_debut: "2026-12-10",
    date_fin: "2026-12-12",
    statut: "confirmee",
    costume_count: 16,
    lines: [
      {
        costume_id: "sample-soldat",
        nom: "Costume Soldat à paillettes",
        quantite: 10,
        prix_location: 225,
      },
      {
        costume_id: "sample-prince",
        nom: "Costume Prince du Pôle Nord",
        quantite: 6,
        prix_location: 225,
      },
    ],
  },
  {
    id: "sample-cmd-2",
    client_nom: "Festival d’hiver",
    client_adresse: "455 Place des Festivals, Montréal (QC)",
    client_email: "logistique@festivaldhiver.example",
    client_telephone: "514-555-0199",
    date_debut: "2026-12-20",
    date_fin: "2026-12-22",
    statut: "brouillon",
    costume_count: 4,
    lines: [
      {
        costume_id: "sample-fee",
        nom: "Costume Fée papillon",
        quantite: 4,
        prix_location: 225,
      },
    ],
  },
];
