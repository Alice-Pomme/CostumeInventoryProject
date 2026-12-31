-- Multi-costume lines per commande (cart checkout).
-- Run in Supabase SQL editor for existing projects.
-- Legacy columns commandes.costume_id / quantite_costumes remain for
-- single-costume orders and as a denormalized summary of the first line.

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

-- No anon/authenticated policies → denied by default.
-- Service role (server) bypasses RLS.
