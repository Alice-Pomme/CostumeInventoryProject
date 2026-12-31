-- Ville du client (ex. « Parade de Joliette »).
-- Exécuter dans l’éditeur SQL Supabase une fois.

ALTER TABLE public.commandes
  ADD COLUMN IF NOT EXISTS client_ville text;

COMMENT ON COLUMN public.commandes.client_ville IS
  'Ville ou lieu de la parade / location (libellé court).';