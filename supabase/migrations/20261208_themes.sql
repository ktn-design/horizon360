-- Horizon 360 : theme du site choisi par l'administrateur principal
-- (clair, gris, sombre, bleu nuit, bleu ciel, rouge, Noel, fete). Voir lib/themes.ts.
-- A coller dans Supabase > SQL Editor, puis "Run". Script idempotent.
alter table public.parametres_site add column if not exists theme text not null default 'clair';
