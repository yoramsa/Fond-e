-- Traitement en arrière-plan : chaque minute, la base appelle /api/worker,
-- qui fait avancer les dossiers en mode autonome (étapes sans décision du cabinet).
-- Le secret partagé (WORKER_SECRET côté Vercel) est stocké dans le coffre Supabase :
--   select vault.create_secret('<secret>', 'legalgo_worker_secret', 'Secret de /api/worker');
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule(
  'legalgo-worker',
  '* * * * *',
  $$ select net.http_post(
       url := 'https://fondee.vercel.app/api/worker',
       headers := jsonb_build_object('content-type', 'application/json', 'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'legalgo_worker_secret')),
       body := '{}'::jsonb,
       timeout_milliseconds := 55000
     ) $$
);
