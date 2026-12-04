-- Horizon 360 : interrupteur de la section Hotels (Admin > Parametres).
-- false = section masquee aux visiteurs (menu, accueil, recherche, pages /hotels et /chambres).
-- A coller dans Supabase > SQL Editor, puis "Run".
alter table public.parametres_site add column if not exists hotels_visibles boolean not null default false;
