-- Costume Inventory — run once in the Supabase SQL editor.
--
-- Access model: RLS is enabled with NO grants for the `anon` role.
-- The private Cursor app reads/writes via the server-only service role key
-- (bypasses RLS). Never put the service role key in client/browser code.

create extension if not exists "pgcrypto";

-- ── pieces ──────────────────────────────────────────────────────────
create table if not exists public.pieces (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  categorie text,
  couleur text,
  stock_total integer default 0,
  photo_url text,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.pieces
  add column if not exists couleur text;

alter table public.pieces enable row level security;

drop policy if exists "pieces_select_anon" on public.pieces;
drop policy if exists "pieces_insert_anon" on public.pieces;
drop policy if exists "pieces_update_anon" on public.pieces;
drop policy if exists "pieces_delete_anon" on public.pieces;
drop policy if exists "pieces_select_authenticated" on public.pieces;
drop policy if exists "pieces_insert_authenticated" on public.pieces;
drop policy if exists "pieces_update_authenticated" on public.pieces;
drop policy if exists "pieces_delete_authenticated" on public.pieces;

-- No policies for anon or authenticated → denied by default.
-- Service role (server) bypasses RLS.

-- ── costumes ────────────────────────────────────────────────────────
create table if not exists public.costumes (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  theme text,
  categorie text,
  photo_url text,
  photo_urls text[] not null default '{}',
  description text,
  nombre integer not null default 1,
  tranche_age text,
  tranches_age text[] not null default '{}',
  tailles text[] not null default '{}',
  prix_location numeric(10, 2) not null default 225,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint costumes_tranche_age_check
    check (
      tranche_age is null
      or tranche_age in ('enfant', 'adolescent', 'adulte')
    )
);

-- Existing projects: add nombre if missing
alter table public.costumes
  add column if not exists nombre integer not null default 1;

alter table public.costumes
  add column if not exists tranche_age text;

alter table public.costumes
  add column if not exists tailles text[] not null default '{}';

alter table public.costumes
  add column if not exists photo_urls text[] not null default '{}';

alter table public.costumes
  add column if not exists tranches_age text[] not null default '{}';

alter table public.costumes
  add column if not exists prix_location numeric(10, 2) not null default 225;

alter table public.costumes
  add column if not exists categorie text;

alter table public.costumes enable row level security;

drop policy if exists "costumes_select_anon" on public.costumes;
drop policy if exists "costumes_insert_anon" on public.costumes;
drop policy if exists "costumes_update_anon" on public.costumes;
drop policy if exists "costumes_delete_anon" on public.costumes;
drop policy if exists "costumes_select_authenticated" on public.costumes;
drop policy if exists "costumes_insert_authenticated" on public.costumes;
drop policy if exists "costumes_update_authenticated" on public.costumes;
drop policy if exists "costumes_delete_authenticated" on public.costumes;

-- ── costume_pieces ──────────────────────────────────────────────────
create table if not exists public.costume_pieces (
  id uuid primary key default gen_random_uuid(),
  costume_id uuid not null references public.costumes (id) on delete cascade,
  piece_id uuid not null references public.pieces (id) on delete cascade,
  quantite_par_costume integer not null default 1,
  ordre_habillage integer not null default 0,
  notes text,
  created_at timestamptz default now(),
  unique (costume_id, piece_id)
);

-- Existing projects: per-costume piece notes (habillage)
alter table public.costume_pieces
  add column if not exists notes text;

alter table public.costume_pieces enable row level security;

drop policy if exists "costume_pieces_select_anon" on public.costume_pieces;
drop policy if exists "costume_pieces_insert_anon" on public.costume_pieces;
drop policy if exists "costume_pieces_update_anon" on public.costume_pieces;
drop policy if exists "costume_pieces_delete_anon" on public.costume_pieces;
drop policy if exists "costume_pieces_select_authenticated" on public.costume_pieces;
drop policy if exists "costume_pieces_insert_authenticated" on public.costume_pieces;
drop policy if exists "costume_pieces_update_authenticated" on public.costume_pieces;
drop policy if exists "costume_pieces_delete_authenticated" on public.costume_pieces;

-- ── commandes ───────────────────────────────────────────────────────
create table if not exists public.commandes (
  id uuid primary key default gen_random_uuid(),
  client_nom text,
  client_adresse text,
  client_email text,
  client_telephone text,
  costume_id uuid references public.costumes (id) on delete set null,
  quantite_costumes integer not null default 1,
  date_debut date,
  date_fin date,
  statut text not null default 'brouillon',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.commandes
  add column if not exists client_adresse text;

alter table public.commandes
  add column if not exists client_email text;

alter table public.commandes
  add column if not exists client_telephone text;

alter table public.commandes enable row level security;

drop policy if exists "commandes_select_anon" on public.commandes;
drop policy if exists "commandes_insert_anon" on public.commandes;
drop policy if exists "commandes_update_anon" on public.commandes;
drop policy if exists "commandes_delete_anon" on public.commandes;
drop policy if exists "commandes_select_authenticated" on public.commandes;
drop policy if exists "commandes_insert_authenticated" on public.commandes;
drop policy if exists "commandes_update_authenticated" on public.commandes;
drop policy if exists "commandes_delete_authenticated" on public.commandes;

-- ── commande_lignes (multi-costume cart) ────────────────────────────
create table if not exists public.commande_lignes (
  id uuid primary key default gen_random_uuid(),
  commande_id uuid not null references public.commandes (id) on delete cascade,
  costume_id uuid not null references public.costumes (id) on delete restrict,
  quantite integer not null default 1
    check (quantite > 0),
  created_at timestamptz default now(),
  unique (commande_id, costume_id)
);

create index if not exists commande_lignes_costume_id_idx
  on public.commande_lignes (costume_id);

create index if not exists commande_lignes_commande_id_idx
  on public.commande_lignes (commande_id);

alter table public.commande_lignes enable row level security;

drop policy if exists "commande_lignes_select_anon" on public.commande_lignes;
drop policy if exists "commande_lignes_insert_anon" on public.commande_lignes;
drop policy if exists "commande_lignes_update_anon" on public.commande_lignes;
drop policy if exists "commande_lignes_delete_anon" on public.commande_lignes;
drop policy if exists "commande_lignes_select_authenticated" on public.commande_lignes;
drop policy if exists "commande_lignes_insert_authenticated" on public.commande_lignes;
drop policy if exists "commande_lignes_update_authenticated" on public.commande_lignes;
drop policy if exists "commande_lignes_delete_authenticated" on public.commande_lignes;

-- ── storage: private bucket; app serves bytes via authenticated /api/piece-photo ─
insert into storage.buckets (id, name, public)
values ('photos-pieces', 'photos-pieces', false)
on conflict (id) do update set public = excluded.public;

drop policy if exists "photos_pieces_public_read" on storage.objects;
drop policy if exists "photos_pieces_anon_insert" on storage.objects;
drop policy if exists "photos_pieces_anon_update" on storage.objects;
drop policy if exists "photos_pieces_anon_delete" on storage.objects;
drop policy if exists "photos_pieces_authenticated_insert" on storage.objects;
drop policy if exists "photos_pieces_authenticated_update" on storage.objects;
drop policy if exists "photos_pieces_authenticated_select" on storage.objects;

-- No anon/authenticated storage policies → denied by default.
-- The private Cursor app reads/writes via the server service role only,
-- after verifying the signed-in Cursor viewer (apps-identity).
