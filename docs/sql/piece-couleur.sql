-- Color of a costume piece.
-- Run in the Supabase SQL editor for existing projects.
-- Does not overwrite existing couleur values.

alter table public.pieces
  add column if not exists couleur text;
