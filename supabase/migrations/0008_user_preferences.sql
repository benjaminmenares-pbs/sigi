-- Preferencias personales (no de la cuenta): por ahora, la hora del recordatorio diario.

create table user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  reminder_hour smallint not null default 21 check (reminder_hour between 0 and 23),
  updated_at timestamptz not null default now()
);

alter table user_preferences enable row level security;

create policy "users view own preferences" on user_preferences
  for select using (user_id = auth.uid());
create policy "users insert own preferences" on user_preferences
  for insert with check (user_id = auth.uid());
create policy "users update own preferences" on user_preferences
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Faltaba poder editar el propio nombre: hasta ahora quedaba fijo desde el onboarding.
create policy "users update own membership" on household_members
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
