-- Soporte para múltiples cuentas por usuario (cuenta de hogar compartida + cuenta personal).

-- Antes: un usuario solo podía pertenecer a UN household. Ahora puede pertenecer a varios
-- (ej. su cuenta personal + la cuenta hogar compartida con su pareja).
alter table household_members drop constraint household_members_user_id_key;

alter table households
  add column type text not null default 'shared' check (type in ('personal', 'shared'));

create or replace function public.create_personal_account(p_display_name text)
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

  insert into households (name, type) values (p_display_name, 'personal') returning id into hh_id;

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
  hh_type text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select id, type into hh_id, hh_type from households where invite_code = upper(p_invite_code);
  if hh_id is null then
    raise exception 'Código de invitación inválido';
  end if;
  if hh_type = 'personal' then
    raise exception 'No puedes unirte a una cuenta personal';
  end if;

  insert into household_members (household_id, user_id, display_name)
  values (hh_id, auth.uid(), p_display_name);

  return hh_id;
end;
$$;
