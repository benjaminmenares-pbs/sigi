-- Ingesta automática de gastos desde Gmail (correos de compra del banco).

create table email_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'gmail' check (provider in ('gmail')),
  email text not null,
  target_account_id uuid not null references households(id) on delete cascade,
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id, provider)
);

-- El refresh token vive en una tabla aparte, sin políticas: solo las Edge Functions
-- (service role) pueden leerla o escribirla. Nunca es accesible desde la app.
create table email_connection_secrets (
  connection_id uuid primary key references email_connections(id) on delete cascade,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);

alter table email_connections enable row level security;
alter table email_connection_secrets enable row level security;

create policy "users view own connections" on email_connections
  for select using (user_id = auth.uid());
create policy "users update own connections" on email_connections
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and is_household_member(target_account_id));

-- Categoría sugerida por el sistema; la categoría definitiva la confirma el usuario.
alter table expenses
  add column suggested_category_id uuid references categories(id) on delete set null;

-- Evita importar dos veces el mismo correo en una cuenta. Los NULL (gastos manuales)
-- no chocan entre sí en un índice único de Postgres.
create unique index expenses_raw_email_unique
  on expenses (household_id, raw_email_id);
