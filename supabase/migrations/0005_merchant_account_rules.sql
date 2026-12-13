-- Aprende a qué cuenta (personal o compartida) va cada comercio, por usuario.
-- La categoría se aprende por cuenta (merchant_category_rules); la cuenta se aprende
-- por persona, porque cada quien reparte sus compras distinto.

create table merchant_account_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_pattern text not null,
  account_id uuid not null references households(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, merchant_pattern)
);

alter table merchant_account_rules enable row level security;

create policy "users view own merchant account rules" on merchant_account_rules
  for select using (user_id = auth.uid());
create policy "users insert own merchant account rules" on merchant_account_rules
  for insert with check (user_id = auth.uid() and is_household_member(account_id));
create policy "users update own merchant account rules" on merchant_account_rules
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and is_household_member(account_id));
create policy "users delete own merchant account rules" on merchant_account_rules
  for delete using (user_id = auth.uid());
