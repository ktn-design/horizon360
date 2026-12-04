-- =====================================================================
-- Horizon 360 : notifications sur le telephone et l'ordinateur (Web Push)
-- =====================================================================
-- A coller dans Supabase > SQL Editor, puis "Run". Idempotent.
--
-- Les abonnements ne sont lus et ecrits QUE par le serveur du site (cle service_role,
-- routes app/api/notifications) : aucune regle RLS ne les ouvre aux navigateurs.
-- =====================================================================

begin;

create table if not exists public.push_abonnements (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  -- Compte connecte au moment de l'abonnement (facultatif : un visiteur peut s'abonner).
  user_id uuid references auth.users(id) on delete cascade,
  email text,
  -- Administrateur principal : recoit les nouveaux messages et les nouvelles reservations.
  est_admin boolean not null default false,
  langue text not null default 'fr' check (langue in ('fr', 'en')),
  -- Preferences « nouveaux biens » : types et villes qui interessent le visiteur.
  nouveautes boolean not null default true,
  types text[] not null default '{maison,salle,hotel}',
  villes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_abonnements_user_idx on public.push_abonnements (user_id);
create index if not exists push_abonnements_email_idx on public.push_abonnements (lower(email));
create index if not exists push_abonnements_admin_idx on public.push_abonnements (est_admin) where est_admin;

alter table public.push_abonnements enable row level security;

-- Evenements deja notifies (evite d'envoyer deux fois la meme notification).
create table if not exists public.notifications_envoyees (
  cle text primary key,
  created_at timestamptz not null default now()
);

alter table public.notifications_envoyees enable row level security;

commit;
