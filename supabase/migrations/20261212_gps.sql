-- Horizon 360 : position GPS des maisons, hotels et salles (cartes sur les fiches).
-- A coller dans Supabase > SQL Editor, puis "Run". Idempotent.
alter table public.maisons add column if not exists latitude double precision;
alter table public.maisons add column if not exists longitude double precision;
alter table public.hotels  add column if not exists latitude double precision;
alter table public.hotels  add column if not exists longitude double precision;
alter table public.salles  add column if not exists latitude double precision;
alter table public.salles  add column if not exists longitude double precision;

-- Coordonnees valides ou vides (les deux ensemble).
do $$
declare t text;
begin
  foreach t in array array['maisons', 'hotels', 'salles'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_gps_check');
    execute format(
      'alter table public.%I add constraint %I check ((latitude is null and longitude is null) or (latitude between -90 and 90 and longitude between -180 and 180))',
      t, t || '_gps_check'
    );
  end loop;
end $$;
