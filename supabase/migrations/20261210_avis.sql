-- =====================================================================
-- Horizon 360 : avis des clients (note sur 5 + commentaire), affiches sur l'accueil
-- =====================================================================
-- A coller tel quel dans Supabase > SQL Editor, puis "Run". Idempotent.
--
-- Regles :
--   - seul un client connecte laisse un avis (un seul par compte, modifiable) ;
--   - tout avis nouveau ou modifie part « en attente » : l'administrateur principal
--     le publie ou le refuse (et peut y repondre) ;
--   - les visiteurs ne voient que les avis publies.
-- =====================================================================

begin;

create table if not exists public.avis (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nom text not null check (char_length(btrim(nom)) between 1 and 80),
  ville text not null default '' check (char_length(ville) <= 80),
  note integer not null check (note between 1 and 5),
  commentaire text not null check (char_length(btrim(commentaire)) between 5 and 1000),
  statut text not null default 'en_attente' check (statut in ('en_attente', 'publie', 'refuse')),
  reponse_admin text check (reponse_admin is null or char_length(reponse_admin) <= 1000),
  created_at timestamptz not null default now(),
  modifie_at timestamptz not null default now(),
  modere_at timestamptz
);

create unique index if not exists avis_un_par_client on public.avis (user_id);
create index if not exists avis_publies_idx on public.avis (statut, created_at desc);

alter table public.avis enable row level security;

drop policy if exists "Avis publies visibles" on public.avis;
create policy "Avis publies visibles" on public.avis
  for select to anon, authenticated
  using (statut = 'publie' or user_id = auth.uid() or public.est_admin());

drop policy if exists "Client depose son avis" on public.avis;
create policy "Client depose son avis" on public.avis
  for insert to authenticated
  with check (user_id = auth.uid() and statut = 'en_attente' and reponse_admin is null and modere_at is null);

drop policy if exists "Client modifie son avis" on public.avis;
create policy "Client modifie son avis" on public.avis
  for update to authenticated
  using (user_id = auth.uid() or public.est_admin())
  with check (user_id = auth.uid() or public.est_admin());

drop policy if exists "Client supprime son avis" on public.avis;
create policy "Client supprime son avis" on public.avis
  for delete to authenticated
  using (user_id = auth.uid() or public.est_admin());

-- Un client qui modifie son avis le renvoie en moderation ; il ne peut toucher ni au
-- statut, ni a la reponse de l'admin. L'admin, lui, modere (statut, reponse).
create or replace function public.avis_avant_modification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  if public.est_admin() then
    if new.statut is distinct from old.statut then
      new.modere_at := now();
    end if;
  else
    new.statut := 'en_attente';
    new.reponse_admin := old.reponse_admin;
    new.modere_at := null;
    new.modifie_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists avis_avant_modification on public.avis;
create trigger avis_avant_modification
  before update on public.avis
  for each row execute function public.avis_avant_modification();

grant select on public.avis to anon, authenticated;
grant insert, update, delete on public.avis to authenticated;

commit;
