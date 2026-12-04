-- =====================================================================
-- Horizon 360 : controle par l'administrateur principal
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run". Idempotent.
-- A executer APRES 20261214_double_authentification.sql.
--
-- 1. Suppressions des hotels, chambres, partenaires (societes), immeubles et appartements
--    (maisons rattachees a un immeuble) : administrateur principal UNIQUEMENT. Les
--    administrateurs secondaires envoient une demande de suppression.
-- 2. Maisons : un administrateur secondaire peut en supprimer 10 par 24 h au maximum.
-- 3. Capacite du projet Supabase (taille de la base, stockage, comptes) pour le principal.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Regles de suppression
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['hotels', 'chambres', 'societes', 'immeubles'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists "Suppression admin" on public.%I', t);
    execute format('create policy "Suppression admin" on public.%I for delete to authenticated using (public.est_admin_principal())', t);
  end loop;
end $$;

-- Maisons : le principal, ou un admin « maisons » pour une maison independante
-- (un appartement d'immeuble demande l'accord du principal).
drop policy if exists "Suppression admin" on public.maisons;
create policy "Suppression admin" on public.maisons
  for delete to authenticated
  using (public.est_admin_principal() or (public.a_permission('maisons') and immeuble_id is null));

-- ---------------------------------------------------------------------
-- 2. Limite de 10 suppressions de maisons par 24 h (administrateurs secondaires)
-- ---------------------------------------------------------------------
create table if not exists public.suppressions_maisons (
  id bigserial primary key,
  user_id uuid not null,
  maison_id text not null,
  maison_titre text,
  created_at timestamptz not null default now()
);
create index if not exists suppressions_maisons_user_idx on public.suppressions_maisons (user_id, created_at desc);
alter table public.suppressions_maisons enable row level security;

drop policy if exists "Lecture par le principal" on public.suppressions_maisons;
create policy "Lecture par le principal" on public.suppressions_maisons
  for select to authenticated using (public.est_admin_principal() or user_id = auth.uid());

create or replace function public.limiter_suppressions_maisons()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nombre integer;
begin
  -- Serveur (cle service_role) ou administrateur principal : pas de limite.
  if auth.uid() is null or public.est_admin_principal() then
    return old;
  end if;
  select count(*) into nombre from public.suppressions_maisons
  where user_id = auth.uid() and created_at > now() - interval '24 hours';
  if nombre >= 10 then
    raise exception 'LIMITE_SUPPRESSIONS: 10 maisons supprimees en 24 h. Envoyez une demande de suppression a l''administrateur principal.'
      using errcode = 'P0001';
  end if;
  insert into public.suppressions_maisons (user_id, maison_id, maison_titre) values (auth.uid(), old.id, old.titre);
  return old;
end;
$$;

drop trigger if exists limiter_suppressions_maisons on public.maisons;
create trigger limiter_suppressions_maisons
  before delete on public.maisons
  for each row execute function public.limiter_suppressions_maisons();

-- ---------------------------------------------------------------------
-- 3. Demandes de suppression (administrateurs secondaires -> principal)
-- ---------------------------------------------------------------------
create table if not exists public.demandes_suppression (
  id uuid primary key default gen_random_uuid(),
  type_element text not null check (type_element in ('hotel', 'chambre', 'societe', 'immeuble', 'maison')),
  element_id text not null,
  element_nom text not null default '',
  -- Ex. l'hotel d'une chambre, pour retrouver la page.
  parent_id text,
  motif text not null default '' check (char_length(motif) <= 500),
  demandeur_id uuid not null default auth.uid(),
  demandeur_email text,
  statut text not null default 'en_attente' check (statut in ('en_attente', 'approuvee', 'refusee')),
  reponse text check (reponse is null or char_length(reponse) <= 500),
  created_at timestamptz not null default now(),
  traitee_at timestamptz,
  traitee_par text
);
create unique index if not exists demandes_suppression_unique_en_attente
  on public.demandes_suppression (type_element, element_id) where statut = 'en_attente';
create index if not exists demandes_suppression_recentes on public.demandes_suppression (statut, created_at desc);
alter table public.demandes_suppression enable row level security;

create or replace function public.section_pour_element(type_element text)
returns text
language sql immutable
as $$
  select case type_element
    when 'hotel' then 'hotels'
    when 'chambre' then 'chambres'
    else 'maisons'
  end;
$$;

drop policy if exists "Voir ses demandes" on public.demandes_suppression;
create policy "Voir ses demandes" on public.demandes_suppression
  for select to authenticated
  using (demandeur_id = auth.uid() or public.est_admin_principal());

drop policy if exists "Envoyer une demande" on public.demandes_suppression;
create policy "Envoyer une demande" on public.demandes_suppression
  for insert to authenticated
  with check (
    demandeur_id = auth.uid()
    and statut = 'en_attente'
    and reponse is null and traitee_at is null
    and public.a_permission(public.section_pour_element(type_element))
  );

drop policy if exists "Traiter les demandes" on public.demandes_suppression;
create policy "Traiter les demandes" on public.demandes_suppression
  for update to authenticated
  using (public.est_admin_principal())
  with check (public.est_admin_principal());

drop policy if exists "Supprimer les demandes" on public.demandes_suppression;
create policy "Supprimer les demandes" on public.demandes_suppression
  for delete to authenticated
  using (public.est_admin_principal() or (demandeur_id = auth.uid() and statut = 'en_attente'));

-- ---------------------------------------------------------------------
-- 4. Capacite du projet (administrateur principal)
-- ---------------------------------------------------------------------
create or replace function public.capacite_site()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, storage, auth
as $$
declare
  resultat jsonb;
begin
  if not public.est_admin_principal() then
    raise exception 'Reserve a l''administrateur principal.';
  end if;

  select jsonb_build_object(
    'base_octets', pg_database_size(current_database()),
    'stockage', coalesce((
      select jsonb_agg(jsonb_build_object('espace', bucket_id, 'octets', octets, 'fichiers', fichiers) order by octets desc)
      from (
        select bucket_id, coalesce(sum((metadata ->> 'size')::bigint), 0) as octets, count(*) as fichiers
        from storage.objects group by bucket_id
      ) s
    ), '[]'::jsonb),
    'comptes', (select count(*) from auth.users),
    'comptes_actifs_30j', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days'),
    'tables', coalesce((
      select jsonb_agg(jsonb_build_object('nom', relname, 'octets', octets, 'lignes', lignes) order by octets desc)
      from (
        select c.relname, pg_total_relation_size(c.oid) as octets, greatest(c.reltuples, 0)::bigint as lignes
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r'
        order by pg_total_relation_size(c.oid) desc
        limit 12
      ) t
    ), '[]'::jsonb)
  ) into resultat;
  return resultat;
end;
$$;

revoke all on function public.capacite_site() from public;
grant execute on function public.capacite_site() to authenticated;

commit;
