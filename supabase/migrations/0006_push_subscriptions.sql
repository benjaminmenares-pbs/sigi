-- Suscripciones de notificaciones push (una por navegador/dispositivo).

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;

create policy "users view own subscriptions" on push_subscriptions
  for select using (user_id = auth.uid());
create policy "users insert own subscriptions" on push_subscriptions
  for insert with check (user_id = auth.uid());
create policy "users delete own subscriptions" on push_subscriptions
  for delete using (user_id = auth.uid());
