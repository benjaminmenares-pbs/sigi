-- Cierre de mes: al saldar un mes queda congelado y no admite más gastos.
--
-- El bloqueo vive en la base y no en la app a propósito: los gastos no entran solo por el
-- formulario, también los crean la importación de Gmail y los recurrentes, que pasan por
-- encima de cualquier chequeo de pantalla.

create table month_closures (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  month date not null,
  closed_by uuid not null references auth.users(id),
  closed_at timestamptz not null default now(),
  unique (household_id, month)
);

create index month_closures_household_idx on month_closures (household_id, month);

alter table month_closures enable row level security;

create policy "members can view closures" on month_closures
  for select using (is_household_member(household_id));
create policy "members can insert closures" on month_closures
  for insert with check (is_household_member(household_id) and closed_by = auth.uid());
create policy "members can delete closures" on month_closures
  for delete using (is_household_member(household_id));

-- security definer para que el trigger pueda mirar los cierres aunque la fila la escriba
-- otro miembro o una función con rol de servicio.
create or replace function public.mes_cerrado(p_household uuid, p_fecha date)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from month_closures
    where household_id = p_household
      and month = date_trunc('month', p_fecha)::date
  );
$$;

create or replace function public.expenses_bloquear_mes_cerrado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if TG_OP = 'DELETE' then
    if mes_cerrado(OLD.household_id, OLD.expense_date) then
      raise exception 'El mes está cerrado: reábrelo para poder cambiar sus gastos';
    end if;
    return OLD;
  end if;

  -- En un UPDATE se miran las dos fechas: ni sacar un gasto de un mes cerrado ni meterlo
  -- en uno. Clasificar un pendiente también cuenta, porque cambia los totales del mes.
  if TG_OP = 'UPDATE' and mes_cerrado(OLD.household_id, OLD.expense_date) then
    raise exception 'El mes está cerrado: reábrelo para poder cambiar sus gastos';
  end if;

  if mes_cerrado(NEW.household_id, NEW.expense_date) then
    raise exception 'El mes está cerrado: reábrelo para poder agregar gastos';
  end if;

  return NEW;
end;
$$;

create trigger expenses_mes_cerrado
  before insert or update or delete on expenses
  for each row execute function public.expenses_bloquear_mes_cerrado();
