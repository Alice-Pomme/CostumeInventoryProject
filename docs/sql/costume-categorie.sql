-- Category for grouping costumes in lists / Commander catalog.
-- Run in Supabase SQL editor for existing projects.

alter table public.costumes
  add column if not exists categorie text;

-- Optional: seed from theme when categorie empty
update public.costumes
set categorie = theme
where (categorie is null or categorie = '')
  and theme is not null
  and theme <> '';
