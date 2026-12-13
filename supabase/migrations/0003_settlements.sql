-- Registro de pagos entre los miembros de una cuenta compartida (saldar deudas).
-- El saldo entre ambos se calcula como una cuenta corriente acumulada: los gastos
-- individuales de todo el tiempo generan la deuda, y cada settlement la reduce.
-- Lo que no se salda se arrastra automáticamente (no hay corte mensual).

create table settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  from_user_id uuid not null references auth.users(id),
  to_user_id uuid not null references auth.users(id),
  amount numeric(12, 2) not null check (amount > 0),
  note text,
  settled_date date not null default current_date,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create index settlements_household_idx on settlements (household_id);

alter table settlements enable row level security;

create policy "members can view settlements" on settlements
  for select using (is_household_member(household_id));
create policy "members can insert settlements" on settlements
  for insert with check (is_household_member(household_id) and created_by = auth.uid());
create policy "members can delete settlements" on settlements
  for delete using (is_household_member(household_id));
