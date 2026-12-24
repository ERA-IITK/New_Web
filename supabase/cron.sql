-- Run once in the Supabase SQL editor, after deploying kaggle-sync.
-- Replace the two placeholders first. CRON_SECRET must match the function secret.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co/functions/v1/kaggle-sync', 'kaggle_sync_url');
select vault.create_secret('YOUR-CRON-SECRET', 'kaggle_cron_secret');

select cron.schedule('kaggle-sync', '*/10 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'kaggle_sync_url'),
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'kaggle_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000);
$$);
