-- Client contact fields on commandes (panier / confirm).
-- Run in Supabase SQL editor for existing projects.

alter table public.commandes
  add column if not exists client_adresse text;

alter table public.commandes
  add column if not exists client_email text;

alter table public.commandes
  add column if not exists client_telephone text;
