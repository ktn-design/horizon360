-- Gel des maisons et appartements.
-- Un bien gele (par exemple un appartement deja loue ou vendu) disparait du site public :
-- listes, recherche, fiche, immeuble et repères de la maquette. Les administrateurs le voient encore.
-- - Tout administrateur ayant la section « maisons » peut geler un bien.
-- - Seul l'administrateur principal peut le degeler.
-- - La suppression d'un appartement d'immeuble demande toujours l'accord du principal
--   (regle de 20261215_controle_principal.sql, inchangee).

alter table public.maisons add column if not exists gele boolean not null default false;
alter table public.maisons add column if not exists gele_le timestamptz;
alter table public.maisons add column if not exists gele_par text;

-- Lecture : le public ne voit pas les biens geles.
drop policy if exists "Lecture publique" on public.maisons;
create policy "Lecture publique" on public.maisons
  for select
  using (not gele or public.a_permission('maisons'));

-- Degel reserve au principal ; date et auteur du gel notes automatiquement.
create or replace function public.controler_gel_maisons()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.gele and not new.gele and not public.est_admin_principal() then
    raise exception 'DEGEL_PRINCIPAL: seul l''administrateur principal peut degeler ce bien.'
      using errcode = '42501';
  end if;
  if new.gele and not old.gele then
    new.gele_le := now();
    new.gele_par := (select email from auth.users where id = auth.uid());
  elsif not new.gele then
    new.gele_le := null;
    new.gele_par := null;
  end if;
  return new;
end;
$$;

drop trigger if exists controler_gel_maisons on public.maisons;
create trigger controler_gel_maisons
  before update on public.maisons
  for each row execute function public.controler_gel_maisons();
