-- Run in Supabase SQL editor for existing projects (CI-2).
alter table public.costumes
  add column if not exists tranche_age text;

alter table public.costumes
  add column if not exists tailles text[] not null default '{}';

-- Optional constraint (skip if already present / conflicts with legacy values)
do $$
begin
  alter table public.costumes
    add constraint costumes_tranche_age_check
    check (
      tranche_age is null
      or tranche_age in ('enfant', 'adolescent', 'adulte')
    );
exception
  when duplicate_object then null;
end $$;
