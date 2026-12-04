-- =====================================================================
-- Horizon 360 : messagerie facon WhatsApp
--   - repondre a un message precis (citation)
--   - pieces jointes : photos, factures, PDF, documents
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run", APRES 20261204_espace_client.sql.
-- Script idempotent (peut etre relance).
--
-- Les fichiers vont dans un espace de stockage PRIVE "messagerie" : chaque fichier est
-- range dans le dossier de sa conversation (<conversation_id>/<fichier>) et seuls le
-- client de cette conversation et l'administrateur principal peuvent l'ouvrir.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Nouvelles colonnes des messages
-- ---------------------------------------------------------------------
alter table public.messages_conversation
  add column if not exists reponse_a uuid references public.messages_conversation(id) on delete set null,
  -- { "nom": "facture.pdf", "chemin": "<conversation_id>/...", "type": "application/pdf", "taille": 12345 }
  add column if not exists piece_jointe jsonb;

-- Un message peut maintenant etre une piece jointe seule (sans texte).
alter table public.messages_conversation drop constraint if exists messages_conversation_contenu_check;
alter table public.messages_conversation drop constraint if exists messages_conversation_contenu_ou_fichier;
alter table public.messages_conversation add constraint messages_conversation_contenu_ou_fichier check (
  char_length(contenu) <= 4000
  and (char_length(btrim(contenu)) >= 1 or piece_jointe is not null)
);
alter table public.messages_conversation alter column contenu set default '';

-- La piece jointe doit etre rangee dans le dossier de SA conversation, et la citation
-- doit venir de la meme conversation.
create or replace function public.messages_verifier()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.piece_jointe is not null then
    if coalesce(new.piece_jointe ->> 'chemin', '') not like new.conversation_id::text || '/%' then
      raise exception 'Piece jointe invalide.';
    end if;
  end if;
  if new.reponse_a is not null and not exists (
    select 1 from public.messages_conversation m
    where m.id = new.reponse_a and m.conversation_id = new.conversation_id
  ) then
    raise exception 'Le message cite n''appartient pas a cette conversation.';
  end if;
  return new;
end;
$$;

drop trigger if exists messages_verifier on public.messages_conversation;
create trigger messages_verifier
  before insert on public.messages_conversation
  for each row execute function public.messages_verifier();

-- Apercu de la conversation : "📎 facture.pdf" pour un fichier sans texte.
create or replace function public.conversation_apres_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  texte text := btrim(regexp_replace(new.contenu, '\s+', ' ', 'g'));
begin
  if texte = '' and new.piece_jointe is not null then
    texte := '📎 ' || coalesce(new.piece_jointe ->> 'nom', 'Fichier');
  end if;
  update public.conversations
  set apercu = left(texte, 160),
      dernier_message_at = new.created_at,
      non_lus_admin = case when new.auteur = 'client' then non_lus_admin + 1 else non_lus_admin end,
      non_lus_client = case when new.auteur = 'admin' then non_lus_client + 1 else non_lus_client end,
      statut = case when new.auteur = 'admin' then 'ouverte' else statut end
  where id = new.conversation_id;
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Stockage prive des pieces jointes (10 Mo maximum par fichier)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'messagerie', 'messagerie', false, 10485760,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'text/csv',
    'application/zip'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Acces a un fichier = acces a la conversation dont il porte le dossier.
create or replace function public.peut_acceder_dossier_conversation(dossier text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.est_admin() or exists (
    select 1 from public.conversations c
    where c.id::text = dossier and c.client_id = auth.uid()
  );
$$;

revoke all on function public.peut_acceder_dossier_conversation(text) from public;
grant execute on function public.peut_acceder_dossier_conversation(text) to authenticated;

drop policy if exists "Messagerie : lecture des fichiers" on storage.objects;
create policy "Messagerie : lecture des fichiers" on storage.objects
  for select to authenticated
  using (bucket_id = 'messagerie' and public.peut_acceder_dossier_conversation((storage.foldername(name))[1]));

drop policy if exists "Messagerie : envoi de fichiers" on storage.objects;
create policy "Messagerie : envoi de fichiers" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'messagerie' and public.peut_acceder_dossier_conversation((storage.foldername(name))[1]));

drop policy if exists "Messagerie : suppression admin" on storage.objects;
create policy "Messagerie : suppression admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'messagerie' and public.est_admin());

commit;
