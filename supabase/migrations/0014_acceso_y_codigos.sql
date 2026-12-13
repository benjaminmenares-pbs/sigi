-- Preparar la app para usuarios de afuera.
--
-- Dos cosas: dejar la conexión a Gmail y el dictado con IA solo para quien tenga acceso
-- explícito (los dos cuestan plata o dependen de una app de Google que está en modo prueba),
-- y alargar el código de invitación, que con 6 caracteres hexadecimales se puede ir probando
-- hasta colarse en un hogar ajeno.

-- ---------------------------------------------------------------------------
-- Acceso por funcionalidad
-- ---------------------------------------------------------------------------

create table feature_access (
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null check (feature in ('gmail', 'dictado-ia')),
  granted_at timestamptz not null default now(),
  primary key (user_id, feature)
);

alter table feature_access enable row level security;

-- Cada uno ve lo suyo y nadie escribe: los permisos se dan desde la base, a mano.
create policy "users view own access" on feature_access
  for select using (user_id = auth.uid());

create or replace function public.tiene_acceso(p_feature text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from feature_access
    where user_id = auth.uid() and feature = p_feature
  );
$$;

-- Benjamin conserva las dos: la casilla conectada es la suya y la API la paga él.
insert into feature_access (user_id, feature)
select u.id, f.feature
from auth.users u
cross join (values ('gmail'), ('dictado-ia')) as f(feature)
where u.email = '<CORREO_DEL_ADMIN>'
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Códigos de invitación más largos
-- ---------------------------------------------------------------------------

-- 10 caracteres de un alfabeto de 32 (sin I, O, 0, 1, que se confunden al dictarlos) dan
-- 2^50 combinaciones, contra las 16,7 millones de antes. Los códigos ya repartidos siguen
-- sirviendo: esto solo cambia los que se generen de ahora en adelante.
create or replace function public.generar_codigo_invitacion()
returns text
language sql
volatile
set search_path = public
as $$
  select string_agg(
    substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1),
    ''
  )
  from generate_series(1, 10);
$$;

alter table households alter column invite_code set default generar_codigo_invitacion();
