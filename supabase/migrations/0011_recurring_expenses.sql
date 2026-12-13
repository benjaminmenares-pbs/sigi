-- Gastos que se repiten mes a mes: membresías (sin fin) y compras en cuotas (con fin).
-- Una regla no es un gasto: cada mes se materializa un gasto real a partir de ella.

create table recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  paid_by uuid references auth.users(id),
  is_shared boolean not null default false,
  split text not null default 'equal' check (split in ('equal', 'payer', 'other')),
  category_id uuid references categories(id) on delete set null,
  name text not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'CLP',
  day_of_month smallint not null default 1 check (day_of_month between 1 and 28),
  -- null = indefinido (una membresía); un número = cuotas que terminan.
  installments_total smallint check (installments_total is null or installments_total > 0),
  installments_done smallint not null default 0,
  next_month date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (is_shared = true or paid_by is not null)
);

create index recurring_expenses_due_idx on recurring_expenses (is_active, next_month);

-- Qué gasto nació de qué regla, para no duplicar y para poder rastrearlo.
alter table expenses add column recurring_id uuid references recurring_expenses(id) on delete set null;
create unique index expenses_recurring_month_unique
  on expenses (recurring_id, expense_date)
  where recurring_id is not null;

alter table recurring_expenses enable row level security;

create policy "members can view recurring" on recurring_expenses
  for select using (is_household_member(household_id));
create policy "members can insert recurring" on recurring_expenses
  for insert with check (is_household_member(household_id) and created_by = auth.uid());
create policy "members can update recurring" on recurring_expenses
  for update using (is_household_member(household_id));
create policy "members can delete recurring" on recurring_expenses
  for delete using (is_household_member(household_id));
