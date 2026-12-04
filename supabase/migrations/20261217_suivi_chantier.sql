-- =====================================================================
-- Horizon 360 : suivi de chantier en 360 des immeubles
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run". Idempotent.
-- Etapes datees du chantier (titre, avancement, commentaire, photos 360), en JSON.
-- =====================================================================

alter table public.immeubles add column if not exists chantier jsonb;

notify pgrst, 'reload schema';

-- Verification : doit afficher la colonne "chantier".
select column_name from information_schema.columns where table_schema = 'public' and table_name = 'immeubles' and column_name = 'chantier';
