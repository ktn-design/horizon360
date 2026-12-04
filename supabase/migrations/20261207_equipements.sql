-- =====================================================================
-- Horizon 360 : equipements et services (groupe electrogene, forage, gardiennage...)
-- et, pour les salles de fete, qui fournit la nourriture et les boissons.
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run". Script idempotent.
-- La liste des equipements possibles est dans lib/equipements.ts (rien a changer ici
-- pour en ajouter un nouveau).
-- =====================================================================

alter table public.maisons add column if not exists equipements text[] not null default '{}';
alter table public.hotels  add column if not exists equipements text[] not null default '{}';
alter table public.salles  add column if not exists equipements text[] not null default '{}';

alter table public.salles add column if not exists nourriture text;
alter table public.salles add column if not exists boissons text;

alter table public.salles drop constraint if exists salles_nourriture_check;
alter table public.salles add constraint salles_nourriture_check
  check (nourriture is null or nourriture in ('incluse', 'option', 'a_apporter'));

alter table public.salles drop constraint if exists salles_boissons_check;
alter table public.salles add constraint salles_boissons_check
  check (boissons is null or boissons in ('incluse', 'option', 'a_apporter'));

-- Recherche rapide des biens ayant un equipement donne (filtres).
create index if not exists maisons_equipements_idx on public.maisons using gin (equipements);
create index if not exists hotels_equipements_idx  on public.hotels  using gin (equipements);
create index if not exists salles_equipements_idx  on public.salles  using gin (equipements);
