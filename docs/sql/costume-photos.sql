-- Multiple photos per costume + couverture (cover).
-- Run in Supabase SQL editor for existing projects.
-- photo_url stays the cover image (lists/cards).
-- photo_urls holds every photo path (detail + print gallery).

alter table public.costumes
  add column if not exists photo_urls text[] not null default '{}';

-- Backfill from legacy single photo_url
update public.costumes
set photo_urls = array[photo_url]
where photo_url is not null
  and photo_url <> ''
  and (photo_urls is null or cardinality(photo_urls) = 0);
