-- Catalogue access, manager roles, request fields, and RLS.
-- Run once in the Supabase SQL editor. This file is not applied by the app.
-- Service role cannot ALTER TABLE from the hosted API.
--
-- Do not invent the first admin password here.
-- After creating Simon’s Auth user in the dashboard (email + password he chooses):
--   insert into public.gestionnaires (user_id, email, role)
--   select id, email, 'admin' from auth.users where email = '<simon-email>';
-- Later admin transfer: update gestionnaires.role. No transfer screen is built yet.
-- Disable public Auth sign-ups in the Supabase dashboard. The app has no signup.

create extension if not exists "pgcrypto";

-- ── costumes: multi ages, optional price column (do not overwrite prices) ─
alter table public.costumes
  add column if not exists tranches_age text[] not null default '{}';

alter table public.costumes
  add column if not exists prix_location numeric(10, 2);

alter table public.costumes
  add column if not exists categorie text;

update public.costumes
set tranches_age = array[tranche_age]
where tranche_age is not null
  and tranche_age <> ''
  and (tranches_age is null or cardinality(tranches_age) = 0);

-- Approved ages, only when the costume still has no age.
update public.costumes
set tranches_age = array['adolescent', 'adulte'],
    tranche_age = 'adolescent'
where nom = 'Bonhomme de neige'
  and (tranche_age is null or tranche_age = '')
  and (tranches_age is null or cardinality(tranches_age) = 0);

update public.costumes
set tranches_age = array['adolescent'],
    tranche_age = 'adolescent'
where nom = 'Fée des neiges bleue'
  and (tranche_age is null or tranche_age = '')
  and (tranches_age is null or cardinality(tranches_age) = 0);

update public.costumes
set tranches_age = array['adolescent'],
    tranche_age = 'adolescent'
where nom = 'Fee lou'
  and (tranche_age is null or tranche_age = '')
  and (tranches_age is null or cardinality(tranches_age) = 0);

update public.costumes
set tranches_age = array['adolescent'],
    tranche_age = 'adolescent'
where nom = 'robe musicale'
  and (tranche_age is null or tranche_age = '')
  and (tranches_age is null or cardinality(tranches_age) = 0);

update public.costumes
set tranches_age = array['adolescent', 'adulte'],
    tranche_age = 'adolescent'
where nom = 'Sorcière Mauve'
  and (tranche_age is null or tranche_age = '')
  and (tranches_age is null or cardinality(tranches_age) = 0);

-- ── commandes: contact, pending status support, request number ────────
alter table public.commandes
  add column if not exists client_adresse text;

alter table public.commandes
  add column if not exists client_email text;

alter table public.commandes
  add column if not exists client_telephone text;

alter table public.commandes
  add column if not exists numero_demande text;

create unique index if not exists commandes_numero_demande_uidx
  on public.commandes (numero_demande)
  where numero_demande is not null;

-- Existing rows keep their statut. New customer requests use en_attente.
-- brouillon, confirmee, and en_cours continue to reserve stock.

-- ── commande_lignes ──────────────────────────────────────────────────
create table if not exists public.commande_lignes (
  id uuid primary key default gen_random_uuid(),
  commande_id uuid not null references public.commandes (id) on delete cascade,
  costume_id uuid not null references public.costumes (id) on delete restrict,
  quantite integer not null default 1 check (quantite > 0),
  created_at timestamptz default now(),
  unique (commande_id, costume_id)
);

alter table public.commande_lignes enable row level security;

-- ── managers ─────────────────────────────────────────────────────────
create table if not exists public.gestionnaires (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role text not null check (role in ('admin', 'gestionnaire')),
  created_at timestamptz not null default now()
);

create unique index if not exists gestionnaires_one_admin
  on public.gestionnaires (role)
  where role = 'admin';

create table if not exists public.invitations_employes (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  invited_by uuid references public.gestionnaires (user_id) on delete set null,
  token_hash text not null,
  statut text not null default 'enregistree'
    check (statut in ('enregistree', 'acceptee', 'annulee')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days')
);

create index if not exists invitations_employes_email_idx
  on public.invitations_employes (lower(email));

alter table public.gestionnaires enable row level security;
alter table public.invitations_employes enable row level security;

create or replace function public.is_gestionnaire()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.gestionnaires g
    where g.user_id = auth.uid()
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.gestionnaires g
    where g.user_id = auth.uid() and g.role = 'admin'
  );
$$;

revoke all on function public.is_gestionnaire() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.is_gestionnaire() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- Nobody can insert themselves. The app writes these tables with the service role.
drop policy if exists gestionnaires_select_self on public.gestionnaires;
create policy gestionnaires_select_self
  on public.gestionnaires
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists invitations_admin_select on public.invitations_employes;
create policy invitations_admin_select
  on public.invitations_employes
  for select
  to authenticated
  using (public.is_admin());

-- ── public catalogue reads: no piece stock ────────────────────────────
alter table public.pieces enable row level security;
alter table public.costumes enable row level security;
alter table public.costume_pieces enable row level security;
alter table public.commandes enable row level security;

revoke all on public.pieces from anon, authenticated;
revoke all on public.costumes from anon, authenticated;
revoke all on public.costume_pieces from anon, authenticated;
revoke all on public.commandes from anon, authenticated;
revoke all on public.commande_lignes from anon, authenticated;
revoke all on public.gestionnaires from anon;
revoke all on public.invitations_employes from anon;

grant select (
  id, nom, categorie, couleur, photo_url, notes, created_at, updated_at
) on public.pieces to anon, authenticated;

grant select on public.costumes to anon, authenticated;
grant select on public.costume_pieces to anon, authenticated;

-- Managers use the app server (service role). Authenticated writes stay behind RLS.
-- Do not GRANT SELECT on pieces.stock_total to anon or authenticated.
grant insert, update, delete on public.pieces to authenticated;
grant insert, update, delete on public.costumes to authenticated;
grant insert, update, delete on public.costume_pieces to authenticated;
grant select, insert, update, delete on public.commandes to authenticated;
grant select, insert, update, delete on public.commande_lignes to authenticated;
grant select on public.gestionnaires to authenticated;
grant select on public.invitations_employes to authenticated;

revoke select (stock_total) on public.pieces from anon, authenticated;

drop policy if exists pieces_select_public on public.pieces;
create policy pieces_select_public
  on public.pieces for select to anon, authenticated
  using (true);

drop policy if exists pieces_manager_write on public.pieces;
create policy pieces_manager_write
  on public.pieces for all to authenticated
  using (public.is_gestionnaire())
  with check (public.is_gestionnaire());

drop policy if exists costumes_select_public on public.costumes;
create policy costumes_select_public
  on public.costumes for select to anon, authenticated
  using (true);

drop policy if exists costumes_manager_write on public.costumes;
create policy costumes_manager_write
  on public.costumes for all to authenticated
  using (public.is_gestionnaire())
  with check (public.is_gestionnaire());

drop policy if exists costume_pieces_select_public on public.costume_pieces;
create policy costume_pieces_select_public
  on public.costume_pieces for select to anon, authenticated
  using (true);

drop policy if exists costume_pieces_manager_write on public.costume_pieces;
create policy costume_pieces_manager_write
  on public.costume_pieces for all to authenticated
  using (public.is_gestionnaire())
  with check (public.is_gestionnaire());

-- Visitors cannot read, change, or list requests.
drop policy if exists commandes_manager_all on public.commandes;
create policy commandes_manager_all
  on public.commandes for all to authenticated
  using (public.is_gestionnaire())
  with check (public.is_gestionnaire());

drop policy if exists commande_lignes_manager_all on public.commande_lignes;
create policy commande_lignes_manager_all
  on public.commande_lignes for all to authenticated
  using (public.is_gestionnaire())
  with check (public.is_gestionnaire());

-- stock_total stays unreadable to anon: it is omitted from the column grant.
-- The Next.js server still uses the service role and must not return stock_total
-- on customer APIs.
