-- =====================================================================
-- Horizon 360 : espace client (favoris) et messagerie client <-> administrateur
-- =====================================================================
-- A coller tel quel dans Supabase > SQL Editor, puis "Run", APRES
-- 20260925_admins_permissions.sql. Script idempotent (peut etre relance).
--
-- Securite (RLS) :
--   - un client ne voit et ne modifie QUE ses favoris et SES conversations ;
--   - seul l'administrateur principal (public.est_admin()) voit toutes les
--     conversations et y repond ;
--   - les compteurs "non lus" et l'apercu sont tenus a jour par la base
--     (declencheur), jamais par le navigateur.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Favoris : maisons, hotels, salles epingles par un client
-- ---------------------------------------------------------------------
create table if not exists public.favoris (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type_bien text not null check (type_bien in ('maison', 'hotel', 'salle')),
  bien_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, type_bien, bien_id)
);

alter table public.favoris enable row level security;

drop policy if exists "Client gere ses favoris" on public.favoris;
create policy "Client gere ses favoris" on public.favoris
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 2. Conversations
-- ---------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_email text not null,
  client_nom text not null default '',
  sujet text not null check (char_length(sujet) between 1 and 200),
  -- Facultatif : la conversation porte sur une reservation ou un bien precis.
  reservation_id text,
  type_bien text check (type_bien in ('maison', 'hotel', 'salle')),
  bien_id text,
  statut text not null default 'ouverte' check (statut in ('ouverte', 'fermee')),
  apercu text not null default '',
  dernier_message_at timestamptz not null default now(),
  non_lus_client integer not null default 0,
  non_lus_admin integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists conversations_client_idx on public.conversations (client_id, dernier_message_at desc);
create index if not exists conversations_recent_idx on public.conversations (dernier_message_at desc);

alter table public.conversations enable row level security;

drop policy if exists "Client voit ses conversations" on public.conversations;
create policy "Client voit ses conversations" on public.conversations
  for select to authenticated
  using (client_id = auth.uid() or public.est_admin());

-- Le client ouvre une conversation pour lui-meme, avec son propre email.
drop policy if exists "Client ouvre une conversation" on public.conversations;
create policy "Client ouvre une conversation" on public.conversations
  for insert to authenticated
  with check (
    client_id = auth.uid()
    and lower(client_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and statut = 'ouverte'
    and non_lus_client = 0
    and non_lus_admin = 0
  );

-- L'administrateur principal peut ouvrir une conversation avec un client
-- (client_id obtenu par public.client_id_par_email ci-dessous).
drop policy if exists "Admin ouvre une conversation" on public.conversations;
create policy "Admin ouvre une conversation" on public.conversations
  for insert to authenticated
  with check (public.est_admin());

-- Fermer / rouvrir / supprimer : administrateur principal uniquement.
-- (Le client marque ses messages lus via public.marquer_conversation_lue.)
drop policy if exists "Admin modifie les conversations" on public.conversations;
create policy "Admin modifie les conversations" on public.conversations
  for update to authenticated
  using (public.est_admin())
  with check (public.est_admin());

drop policy if exists "Admin supprime les conversations" on public.conversations;
create policy "Admin supprime les conversations" on public.conversations
  for delete to authenticated
  using (public.est_admin());

-- ---------------------------------------------------------------------
-- 3. Messages d'une conversation
-- ---------------------------------------------------------------------
create table if not exists public.messages_conversation (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  auteur text not null check (auteur in ('client', 'admin')),
  auteur_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  contenu text not null check (char_length(btrim(contenu)) between 1 and 4000),
  lu boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_idx on public.messages_conversation (conversation_id, created_at);

alter table public.messages_conversation enable row level security;

drop policy if exists "Lecture des messages de ses conversations" on public.messages_conversation;
create policy "Lecture des messages de ses conversations" on public.messages_conversation
  for select to authenticated
  using (
    public.est_admin()
    or exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.client_id = auth.uid()
    )
  );

-- Le client ecrit dans SA conversation, tant qu'elle est ouverte.
drop policy if exists "Client ecrit dans sa conversation" on public.messages_conversation;
create policy "Client ecrit dans sa conversation" on public.messages_conversation
  for insert to authenticated
  with check (
    auteur = 'client'
    and auteur_id = auth.uid()
    and lu = false
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.client_id = auth.uid() and c.statut = 'ouverte'
    )
  );

drop policy if exists "Admin repond" on public.messages_conversation;
create policy "Admin repond" on public.messages_conversation
  for insert to authenticated
  with check (auteur = 'admin' and auteur_id = auth.uid() and lu = false and public.est_admin());

drop policy if exists "Admin supprime un message" on public.messages_conversation;
create policy "Admin supprime un message" on public.messages_conversation
  for delete to authenticated
  using (public.est_admin());

-- ---------------------------------------------------------------------
-- 4. Mise a jour automatique de la conversation a chaque message
-- ---------------------------------------------------------------------
create or replace function public.conversation_apres_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set apercu = left(regexp_replace(new.contenu, '\s+', ' ', 'g'), 160),
      dernier_message_at = new.created_at,
      non_lus_admin = case when new.auteur = 'client' then non_lus_admin + 1 else non_lus_admin end,
      non_lus_client = case when new.auteur = 'admin' then non_lus_client + 1 else non_lus_client end,
      -- Une reponse de l'administrateur rouvre une conversation fermee.
      statut = case when new.auteur = 'admin' then 'ouverte' else statut end
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists conversation_apres_message on public.messages_conversation;
create trigger conversation_apres_message
  after insert on public.messages_conversation
  for each row execute function public.conversation_apres_message();

-- ---------------------------------------------------------------------
-- 5. Marquer une conversation comme lue (client ou administrateur)
-- ---------------------------------------------------------------------
create or replace function public.marquer_conversation_lue(p_conversation uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.est_admin() then
    update public.messages_conversation set lu = true
      where conversation_id = p_conversation and auteur = 'client' and not lu;
    update public.conversations set non_lus_admin = 0 where id = p_conversation;
  elsif exists (select 1 from public.conversations where id = p_conversation and client_id = auth.uid()) then
    update public.messages_conversation set lu = true
      where conversation_id = p_conversation and auteur = 'admin' and not lu;
    update public.conversations set non_lus_client = 0 where id = p_conversation;
  end if;
end;
$$;

revoke all on function public.marquer_conversation_lue(uuid) from public;
grant execute on function public.marquer_conversation_lue(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Administrateur : retrouver le compte client d'un email
--    (pour repondre a un message du formulaire de contact dans l'espace client)
-- ---------------------------------------------------------------------
create or replace function public.client_id_par_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = public, auth
as $$
  select u.id from auth.users u
  where public.est_admin() and lower(u.email) = lower(btrim(p_email))
  limit 1;
$$;

revoke all on function public.client_id_par_email(text) from public;
grant execute on function public.client_id_par_email(text) to authenticated;

-- ---------------------------------------------------------------------
-- 7. Temps reel : nouveaux messages affiches sans recharger la page
--    (le RLS s'applique aussi aux evenements temps reel)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
    ) then
      alter publication supabase_realtime add table public.conversations;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages_conversation'
    ) then
      alter publication supabase_realtime add table public.messages_conversation;
    end if;
  end if;
end $$;

commit;
