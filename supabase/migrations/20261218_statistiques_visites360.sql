-- =====================================================================
-- Horizon 360 : statistiques des visites 360 et de la regie publicitaire
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run". Idempotent.
-- Pieces vues, clics sur les objets, hologrammes, videos, liens, affichages et clics des
-- publicites (par annonceur). Ecrit uniquement par le serveur (/api/evenement-visite),
-- lu uniquement par les administrateurs. Aucune donnee personnelle.
-- =====================================================================

begin;

create table if not exists public.evenements_visites (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  bien_type text not null check (bien_type in ('maison', 'hotel', 'salle', 'chambre')),
  bien_id text not null check (char_length(bien_id) <= 100),
  evenement text not null check (evenement in (
    'vue_piece', 'clic_objet', 'clic_hologramme', 'clic_video', 'clic_lien', 'lecture_youtube',
    'affichage_pub', 'clic_pub', 'vr', 'ensemble', 'guide_question', 'partage', 'metre'
  )),
  piece text check (piece is null or char_length(piece) <= 100),
  repere text check (repere is null or char_length(repere) <= 100),
  libelle text check (libelle is null or char_length(libelle) <= 120),
  annonceur text check (annonceur is null or char_length(annonceur) <= 80),
  visiteur text check (visiteur is null or char_length(visiteur) <= 64),
  source text check (source is null or source in ('site', 'application'))
);
create index if not exists evenements_visites_date_idx on public.evenements_visites (created_at desc);
create index if not exists evenements_visites_bien_idx on public.evenements_visites (bien_type, bien_id, created_at desc);
create index if not exists evenements_visites_annonceur_idx on public.evenements_visites (annonceur, created_at desc) where annonceur is not null;

alter table public.evenements_visites enable row level security;

drop policy if exists "Lecture par les administrateurs" on public.evenements_visites;
create policy "Lecture par les administrateurs" on public.evenements_visites
  for select to authenticated
  using (public.a_permission('maisons') or public.a_permission('hotels') or public.a_permission('salles') or public.a_permission('chambres'));

commit;

-- Verification : doit afficher 0 (table vide).
select count(*) from public.evenements_visites;
