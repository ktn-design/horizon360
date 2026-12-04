-- =====================================================================
-- Horizon 360 : verification en deux etapes (code a 6 chiffres) des administrateurs
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run". Idempotent.
--
-- Un administrateur qui a active la verification en deux etapes (Admin > Mon compte)
-- n'a AUCUN droit d'administration tant que sa session n'a pas ete validee par le code
-- (niveau « aal2 » de Supabase), meme s'il connait le mot de passe.
-- Les administrateurs sans verification en deux etapes ne sont pas concernes.
-- =====================================================================

begin;

-- Vrai si la session actuelle a passe la verification en deux etapes, ou si le compte
-- ne l'a pas activee.
create or replace function public.double_auth_ok()
returns boolean
language sql stable security definer set search_path = public, auth
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors f
        where f.user_id = auth.uid() and f.status = 'verified'
      );
$$;

create or replace function public.est_admin_principal()
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.double_auth_ok() and exists (
    select 1 from public.admin_comptes
    where user_id = auth.uid() and role = 'principal' and actif
  );
$$;

create or replace function public.a_permission(section text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.double_auth_ok() and exists (
    select 1 from public.admin_comptes
    where user_id = auth.uid() and actif
      and (role = 'principal' or section = any(permissions))
  );
$$;

-- Profil admin : rien tant que le code n'a pas ete saisi (le site et proxy.ts refusent
-- alors l'acces aux pages /admin).
create or replace function public.mon_profil_admin()
returns table (user_id uuid, email text, role text, permissions text[], actif boolean)
language sql stable security definer set search_path = public
as $$
  select c.user_id, c.email, c.role, c.permissions, c.actif
  from public.admin_comptes c
  where c.user_id = auth.uid() and public.double_auth_ok();
$$;

revoke all on function public.double_auth_ok() from public;
grant execute on function public.double_auth_ok() to authenticated;
revoke all on function public.mon_profil_admin() from public;
grant execute on function public.mon_profil_admin() to authenticated;

commit;
