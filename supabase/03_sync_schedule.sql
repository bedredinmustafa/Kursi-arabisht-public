-- =============================================================================
-- KURSI ARABISHT — Sinkronizimi Automatik çdo 6 orë (pg_cron + pg_net)
-- =============================================================================
-- Lexon sekretin e sinkronizimit direkt nga private_config.app_settings,
-- kështu që nuk ka nevojë ta kopjoni manualisht në asnjë vend.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule('kursi-arabisht-sync-fjalori')
WHERE EXISTS (
  SELECT 1 FROM cron.job WHERE jobname = 'kursi-arabisht-sync-fjalori'
);

SELECT cron.schedule(
  'kursi-arabisht-sync-fjalori',
  '15 */6 * * *',
  $$
  SELECT net.http_post(
    url := 'https://tpbcjbsjhtwzmmpydcao.supabase.co/functions/v1/sync-fjalori',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', (SELECT value FROM private_config.app_settings WHERE key = 'sync_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
