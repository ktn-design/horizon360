-- Horizon 360 : images qui defilent en fond de chaque page (publicite possible).
-- { "maisons": [ { "url": "...", "legende": "Hotel Karibu - reservez", "lien": "https://..." } ], ... }
-- Pages possibles : voir lib/fondsPages.ts. A coller dans Supabase > SQL Editor, puis "Run".
alter table public.parametres_site add column if not exists fonds_pages jsonb;
