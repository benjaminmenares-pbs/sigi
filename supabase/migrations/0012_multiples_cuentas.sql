-- Varias cuentas por usuario.
--
-- El modelo de datos ya lo permitía desde 0002 (household_members perdió el unique por user_id),
-- pero faltaba una forma de crear cuentas nuevas sin pasar por el onboarding. Además
-- create_personal_account usaba el mismo texto para el nombre de la cuenta y para el nombre de la
-- persona dentro de ella: con una sola cuenta personal no se notaba, con varias sí.

-- Crea una cuenta (personal o compartida) y mete al usuario como miembro.
-- El nombre de la persona se hereda de sus cuentas existentes; solo el nombre de la cuenta se pide.
create or replace function public.create_account(p_name text, p_type text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hh_id uuid;
  v_display_name text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if coalesce(trim(p_name), '') = '' then
    raise exception 'La cuenta necesita un nombre';
  end if;

  if p_type not in ('personal', 'shared') then
    raise exception 'Tipo de cuenta inválido';
  end if;

  -- Cómo te llamas en tus otras cuentas; si es la primera, el inicio del correo.
  select display_name into v_display_name
  from household_members
  where user_id = auth.uid()
  order by created_at
  limit 1;

  if v_display_name is null then
    select split_part(email, '@', 1) into v_display_name from auth.users where id = auth.uid();
  end if;

  insert into households (name, type) values (trim(p_name), p_type) returning id into hh_id;

  insert into household_members (household_id, user_id, display_name)
  values (hh_id, auth.uid(), coalesce(v_display_name, 'Yo'));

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

-- Unirse con código desde una cuenta que ya existe: el nombre ya no se pide (se hereda), y
-- estar repetido deja de ser un error de constraint para pasar a ser un mensaje entendible.
create or replace function public.join_account(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hh_id uuid;
  hh_type text;
  v_display_name text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select id, type into hh_id, hh_type
  from households
  where invite_code = upper(trim(p_invite_code));

  if hh_id is null then
    raise exception 'Código de invitación inválido';
  end if;
  if hh_type = 'personal' then
    raise exception 'Esa es una cuenta personal: no se puede compartir';
  end if;

  if exists (
    select 1 from household_members where household_id = hh_id and user_id = auth.uid()
  ) then
    raise exception 'Ya eres parte de esa cuenta';
  end if;

  select display_name into v_display_name
  from household_members
  where user_id = auth.uid()
  order by created_at
  limit 1;

  if v_display_name is null then
    select split_part(email, '@', 1) into v_display_name from auth.users where id = auth.uid();
  end if;

  insert into household_members (household_id, user_id, display_name)
  values (hh_id, auth.uid(), coalesce(v_display_name, 'Yo'));

  return hh_id;
end;
$$;

-- Renombrar una cuenta: con varias en la lista, poder corregir el nombre deja de ser un lujo.
create or replace function public.rename_account(p_account_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_household_member(p_account_id) then
    raise exception 'No eres parte de esa cuenta';
  end if;

  if coalesce(trim(p_name), '') = '' then
    raise exception 'La cuenta necesita un nombre';
  end if;

  update households set name = trim(p_name) where id = p_account_id;
end;
$$;
