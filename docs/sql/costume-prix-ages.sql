-- Multi age bands + rental price per costume.
-- Run in Supabase SQL editor for existing projects.

alter table public.costumes
  add column if not exists tranches_age text[] not null default '{}';

alter table public.costumes
  add column if not exists prix_location numeric(10, 2) not null default 225;

-- Backfill ages from legacy single tranche_age
update public.costumes
set tranches_age = array[tranche_age]
where tranche_age is not null
  and tranche_age <> ''
  and (tranches_age is null or cardinality(tranches_age) = 0);

-- Ensure demo default price where null somehow slipped in
update public.costumes
set prix_location = 225
where prix_location is null;
