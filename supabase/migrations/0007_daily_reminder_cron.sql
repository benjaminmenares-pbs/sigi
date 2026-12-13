-- Dispara daily-reminder cada hora. La función decide si corresponde avisar:
-- solo envía a las 21:00 de Chile, así el horario de verano no la descuadra.
-- Usa la anon key (pública, apta para el navegador); el modo forzado exige CRON_SECRET.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'daily-reminder') then
    perform cron.unschedule('daily-reminder');
  end if;
end
$$;

select cron.schedule(
  'daily-reminder',
  '7 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/daily-reminder',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer <SUPABASE_ANON_KEY>"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
