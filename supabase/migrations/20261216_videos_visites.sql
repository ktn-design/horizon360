-- =====================================================================
-- Horizon 360 : videos dans les visites 360 (ecran flottant ou plaque sur un mur)
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run". Idempotent.
-- Les reperes (fiches objets, hologrammes, videos, mesures...) sont enregistres dans la
-- colonne « panoramas » deja existante : seul l'espace de stockage des videos est a creer.
-- =====================================================================

begin;

-- Espace public "videos" : fichiers .mp4 / .webm / .mov jusqu'a 50 Mo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 52428800, array['video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins envoient des videos" on storage.objects;
create policy "Admins envoient des videos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'videos' and (public.a_permission('maisons') or public.a_permission('salles')
    or public.a_permission('hotels') or public.a_permission('chambres')));

drop policy if exists "Admins suppriment des videos" on storage.objects;
create policy "Admins suppriment des videos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'videos' and (public.a_permission('maisons') or public.a_permission('salles')
    or public.a_permission('hotels') or public.a_permission('chambres')));

commit;

-- Verification : doit afficher l'espace "videos".
select id, public, file_size_limit from storage.buckets where id = 'videos';
