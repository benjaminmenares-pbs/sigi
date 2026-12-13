-- Nuestras Finanzas — esquema inicial
-- Ejecutar en el SQL Editor de Supabase (o vía `supabase db push`).

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  unique (household_id, user_id),
  unique (user_id) -- MVP: cada usuario pertenece a un solo hogar
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null,
  icon text,
  color text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (household_id, name)
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  paid_by uuid references auth.users(id),
  is_shared boolean not null default false,
  category_id uuid references categories(id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'CLP',
  merchant text,
  description text,
  expense_date date not null default current_date,
  source text not null default 'manual' check (source in ('manual', 'bank_email')),
  status text not null default 'categorized' check (status in ('pending', 'categorized')),
  raw_email_id text,
  created_at timestamptz not null default now(),
  check (is_shared = true or paid_by is not null)
);

create index expenses_household_date_idx on expenses (household_id, expense_date);

create table incomes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'CLP',
  description text,
  income_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index incomes_household_date_idx on incomes (household_id, income_date);

create table budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  category_id uuid not null references categories(id) on delete cascade,
  month date not null,
  amount numeric(12, 2) not null check (amount >= 0),
  created_at timestamptz not null default now(),
  unique (household_id, category_id, month)
);

create table merchant_category_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  merchant_pattern text not null,
  category_id uuid not null references categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (household_id, merchant_pattern)
);

-- ---------------------------------------------------------------------------
-- Helper: ¿el usuario actual pertenece a este hogar?
-- SECURITY DEFINER para poder consultar household_members sin recursión de RLS.
-- ---------------------------------------------------------------------------

create or replace function public.is_household_member(hh_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from household_members
    where household_id = hh_id and user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- RPCs para crear/unirse a un hogar (evita políticas de insert abiertas)
-- ---------------------------------------------------------------------------

create or replace function public.create_household(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hh_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  insert into households (name) values (p_name) returning id into hh_id;

  insert into household_members (household_id, user_id, display_name)
  values (hh_id, auth.uid(), p_display_name);

  insert into categories (household_id, name, is_default) values
    (hh_id, 'Comida', true),
    (hh_id, 'Transporte', true),
    (hh_id, 'Vivienda', true),
    (hh_id, 'Servicios', true),
    (hh_id, 'Salud', true),
    (hh_id, 'Entretenimiento', true),
    (hh_id, 'Compras', true),
    (hh_id, 'Educación', true),
    (hh_id, 'Mascotas', true),
    (hh_id, 'Ahorro / Inversión', true),
    (hh_id, 'Otros', true);

  return hh_id;
end;
$$;

create or replace function public.join_household(p_invite_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hh_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select id into hh_id from households where invite_code = upper(p_invite_code);
  if hh_id is null then
    raise exception 'Código de invitación inválido';
  end if;

  insert into household_members (household_id, user_id, display_name)
  values (hh_id, auth.uid(), p_display_name);

  return hh_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table households enable row level security;
alter table household_members enable row level security;
alter table categories enable row level security;
alter table expenses enable row level security;
alter table incomes enable row level security;
alter table budgets enable row level security;
alter table merchant_category_rules enable row level security;

create policy "members can view household" on households
  for select using (is_household_member(id));

create policy "members can view membership" on household_members
  for select using (is_household_member(household_id));

create policy "members can view categories" on categories
  for select using (is_household_member(household_id));
create policy "members can insert categories" on categories
  for insert with check (is_household_member(household_id));
create policy "members can update categories" on categories
  for update using (is_household_member(household_id));
create policy "members can delete categories" on categories
  for delete using (is_household_member(household_id) and not is_default);

create policy "members can view expenses" on expenses
  for select using (is_household_member(household_id));
create policy "members can insert expenses" on expenses
  for insert with check (is_household_member(household_id) and created_by = auth.uid());
create policy "members can update expenses" on expenses
  for update using (is_household_member(household_id));
create policy "members can delete expenses" on expenses
  for delete using (is_household_member(household_id));

create policy "members can view incomes" on incomes
  for select using (is_household_member(household_id));
create policy "members can insert incomes" on incomes
  for insert with check (is_household_member(household_id) and user_id = auth.uid());
create policy "members can update incomes" on incomes
  for update using (is_household_member(household_id) and user_id = auth.uid());
create policy "members can delete incomes" on incomes
  for delete using (is_household_member(household_id) and user_id = auth.uid());

create policy "members can view budgets" on budgets
  for select using (is_household_member(household_id));
create policy "members can upsert budgets" on budgets
  for insert with check (is_household_member(household_id));
create policy "members can update budgets" on budgets
  for update using (is_household_member(household_id));
create policy "members can delete budgets" on budgets
  for delete using (is_household_member(household_id));

create policy "members can view merchant rules" on merchant_category_rules
  for select using (is_household_member(household_id));
create policy "members can manage merchant rules" on merchant_category_rules
  for all using (is_household_member(household_id)) with check (is_household_member(household_id));
