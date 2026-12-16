-- Lors de la remise à zéro du schéma public (reprovisioning du projet
-- Supabase réel), seul `postgres` et `service_role` ont reçu les privilèges
-- par défaut sur les tables ; `anon` et `authenticated` n'avaient aucun
-- GRANT au niveau table (seulement GRANT USAGE sur le schéma). PostgreSQL
-- refuse donc toute requête de ces rôles avant même l'évaluation des
-- politiques RLS ("permission denied for table ..."), rendant l'espace
-- cabinet illisible pour tout utilisateur connecté malgré des politiques
-- RLS correctes. Les politiques RLS existantes restent la véritable
-- barrière de sécurité par ligne ; ce correctif ne fait que restaurer les
-- privilèges de base attendus par Supabase par défaut sur un nouveau
-- projet.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to anon;
grant usage, select on all sequences in schema public to authenticated, anon;
grant execute on all functions in schema public to authenticated, anon;

alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
