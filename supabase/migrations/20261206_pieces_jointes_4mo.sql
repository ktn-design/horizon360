-- Horizon 360 : pieces jointes de la messagerie limitees a 4 Mo (au lieu de 10 Mo).
-- A coller dans Supabase > SQL Editor, puis "Run" (apres 20261205_messagerie_pieces_jointes.sql).
update storage.buckets set file_size_limit = 4194304 where id = 'messagerie';
