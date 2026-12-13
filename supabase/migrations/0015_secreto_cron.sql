-- Las funciones que corren por cron (daily-reminder, materialize-recurring) respondían 200
-- a cualquiera que supiera la URL: no tienen un usuario detrás que autenticar.
--
-- El secreto que las identifica vive acá y no en el entorno de las funciones. Así el cron lo
-- lee al momento de llamar (no queda escrito en la definición del job) y la función lo valida
-- contra la base sin tener que conocerlo. Nadie lo copia a mano y no aparece en ningún log.

create table cron_auth (
  id boolean primary key default true check (id),
  secreto text not null default encode(gen_random_bytes(32), 'hex'),
  rotado_at timestamptz not null default now()
);

-- Sin políticas: ni anon ni authenticated pueden leerla. Solo el rol de servicio y las
-- funciones security definer de más abajo.
alter table cron_auth enable row level security;

insert into cron_auth (id) values (true) on conflict do nothing;

-- La función de borde manda la cabecera que recibió y la base dice si corresponde. El valor
-- nunca sale de la base.
create or replace function public.validar_secreto_cron(p_secreto text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from cron_auth where secreto = p_secreto);
$$;

revoke all on function public.validar_secreto_cron(text) from public, anon, authenticated;
grant execute on function public.validar_secreto_cron(text) to service_role;

-- ---------------------------------------------------------------------------
-- Los cron vuelven a programarse leyendo el secreto en cada corrida
-- ---------------------------------------------------------------------------

select cron.unschedule('daily-reminder');
select cron.unschedule('materialize-recurring');

select cron.schedule('daily-reminder', '7 * * * *', $cron$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/daily-reminder',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <SUPABASE_ANON_KEY>',
      'x-cron-secret', (select secreto from cron_auth limit 1)
    ),
    body := '{}'::jsonb
  );
$cron$);

select cron.schedule('materialize-recurring', '23 9 * * *', $cron$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/materialize-recurring',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <SUPABASE_ANON_KEY>',
      'x-cron-secret', (select secreto from cron_auth limit 1)
    ),
    body := '{}'::jsonb
  );
$cron$);
