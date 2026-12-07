-- =====================================================================
-- Buzón de Navidad · Esquema, seguridad (RLS) y funciones
-- Ejecutar COMPLETO en Supabase > SQL Editor, una sola vez.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- Esquema privado: NO queda expuesto por la API de Supabase.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------

-- Configuración del evento (una sola fila)
create table if not exists public.settings (
  id           smallint primary key default 1 check (id = 1),
  event_at     timestamptz not null,               -- día del intercambio
  edit_lock_at timestamptz not null,               -- desde aquí no se editan listas
  min_amount   integer not null check (min_amount >= 0)
);

insert into public.settings (event_at, edit_lock_at, min_amount)
values ('2026-12-25 00:00:00-03', '2026-12-23 00:00:00-03', 25000)
on conflict (id) do nothing;

-- Perfil público de cada usuario
create table if not exists public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  username             text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name         text not null check (char_length(display_name) between 1 and 30),
  icon                 text not null default '🎁' check (char_length(icon) between 1 and 8),
  is_admin             boolean not null default false,
  is_participant       boolean not null default true,
  must_change_password boolean not null default true,
  created_at           timestamptz not null default now()
);

-- Deseos: máximo 3 por persona (posición 1, 2 o 3, única por usuario)
create table if not exists public.wishes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  position   smallint not null check (position between 1 and 3),
  title      text not null check (char_length(title) between 1 and 80),
  url        text check (url is null or (char_length(url) <= 500 and url ~* '^https://[^\s<>"'']+$')),
  notes      text check (notes is null or char_length(notes) <= 200),
  updated_at timestamptz not null default now(),
  constraint wishes_user_position_key unique (user_id, position) deferrable initially immediate
);

create index if not exists wishes_user_idx on public.wishes (user_id);

-- Contraseñas reales (bcrypt). Privado: nadie las lee desde la API.
create table if not exists private.credentials (
  user_id       uuid primary key references public.profiles (id) on delete cascade,
  password_hash text not null,
  updated_at    timestamptz not null default now()
);

-- Intentos fallidos por nombre de usuario (también para usuarios que no existen)
create table if not exists private.login_attempts (
  username     text primary key,
  failed_count smallint not null default 0,
  locked_until timestamptz
);

-- ---------------------------------------------------------------------
-- 2. Normalización de deseos
-- ---------------------------------------------------------------------
create or replace function public.wishes_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.title      := btrim(new.title);
  new.notes      := nullif(btrim(coalesce(new.notes, '')), '');
  new.url        := nullif(btrim(coalesce(new.url, '')), '');
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists wishes_before_write on public.wishes;
create trigger wishes_before_write
before insert or update on public.wishes
for each row execute function public.wishes_before_write();

-- ---------------------------------------------------------------------
-- 3. Funciones auxiliares
-- ---------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.edits_locked()
returns boolean language sql stable security definer set search_path = '' as $$
  select now() >= (select s.edit_lock_at from public.settings s where s.id = 1);
$$;

-- Bloqueo: 3 intentos fallidos => 5 minutos
create or replace function private.active_lock(p_username text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_until timestamptz;
begin
  insert into private.login_attempts (username) values (p_username)
  on conflict (username) do nothing;

  select a.locked_until into v_until
  from private.login_attempts a
  where a.username = p_username
  for update;                                   -- evita carreras entre intentos simultáneos

  if v_until is not null and v_until > now() then
    return v_until;
  end if;
  return null;
end $$;

create or replace function private.register_failure(p_username text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_count smallint;
  v_until timestamptz;
  c_max   constant smallint := 3;
begin
  update private.login_attempts
     set failed_count = failed_count + 1, locked_until = null
   where username = p_username
  returning failed_count into v_count;

  if v_count >= c_max then
    v_until := now() + interval '5 minutes';
    update private.login_attempts
       set failed_count = 0, locked_until = v_until
     where username = p_username;
    return jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_until);
  end if;

  return jsonb_build_object('ok', false, 'error', 'invalid', 'remaining', c_max - v_count);
end $$;

create or replace function private.clear_failures(p_username text)
returns void language sql security definer set search_path = '' as $$
  delete from private.login_attempts where username = p_username;
$$;

-- ---------------------------------------------------------------------
-- 4. Login (solo lo llama la Edge Function con la service_role)
-- ---------------------------------------------------------------------
create or replace function public.app_login_check(p_username text, p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_until timestamptz;
  v_id    uuid;
  v_hash  text;
  v_email text;
begin
  p_username := lower(btrim(coalesce(p_username, '')));
  if p_username !~ '^[a-z0-9_]{3,30}$'
     or p_password is null or char_length(p_password) not between 1 and 72 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  v_until := private.active_lock(p_username);
  if v_until is not null then
    return jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_until);
  end if;

  select p.id, c.password_hash, u.email
    into v_id, v_hash, v_email
    from public.profiles p
    join private.credentials c on c.user_id = p.id
    join auth.users u          on u.id = p.id
   where p.username = p_username;

  if v_id is null then
    -- Mismo costo de tiempo aunque el usuario no exista
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10));
    return private.register_failure(p_username);
  end if;

  if v_hash <> extensions.crypt(p_password, v_hash) then
    return private.register_failure(p_username);
  end if;

  perform private.clear_failures(p_username);
  return jsonb_build_object('ok', true, 'user_id', v_id, 'email', v_email);
end $$;

-- ---------------------------------------------------------------------
-- 5. Cambio de contraseña (usuario conectado)
-- ---------------------------------------------------------------------
create or replace function public.app_change_password(p_current text, p_new text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := auth.uid();
  v_username text;
  v_hash     text;
  v_until    timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if p_new is null or char_length(p_new) not between 8 and 72 then
    return jsonb_build_object('ok', false, 'error', 'weak');
  end if;
  if p_new = p_current then
    return jsonb_build_object('ok', false, 'error', 'same');
  end if;

  select p.username, c.password_hash into v_username, v_hash
    from public.profiles p
    join private.credentials c on c.user_id = p.id
   where p.id = v_uid;

  if v_username is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  v_until := private.active_lock(v_username);
  if v_until is not null then
    return jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_until);
  end if;

  if p_current is null or v_hash <> extensions.crypt(p_current, v_hash) then
    return private.register_failure(v_username);
  end if;

  update private.credentials
     set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)),
         updated_at    = now()
   where user_id = v_uid;

  update public.profiles set must_change_password = false where id = v_uid;
  perform private.clear_failures(v_username);

  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- 6. Funciones de administrador
-- ---------------------------------------------------------------------
create or replace function public.app_admin_reset_password(p_user_id uuid, p_new text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_username text;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_new is null or char_length(p_new) not between 8 and 72 then
    return jsonb_build_object('ok', false, 'error', 'weak');
  end if;

  select username into v_username from public.profiles where id = p_user_id;
  if v_username is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update private.credentials
     set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)),
         updated_at    = now()
   where user_id = p_user_id;

  update public.profiles set must_change_password = true where id = p_user_id;
  perform private.clear_failures(v_username);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.app_admin_unlock(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_username text;
begin
  if not public.is_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select username into v_username from public.profiles where id = p_user_id;
  if v_username is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform private.clear_failures(v_username);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- 7. Reordenar deseos (respeta RLS: security invoker)
-- ---------------------------------------------------------------------
create or replace function public.swap_wish_positions(p_a uuid, p_b uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_pa smallint; v_pb smallint;
  v_ua uuid;     v_ub uuid;
begin
  select position, user_id into v_pa, v_ua from public.wishes where id = p_a;
  select position, user_id into v_pb, v_ub from public.wishes where id = p_b;
  if v_pa is null or v_pb is null or v_ua <> v_ub then
    raise exception 'Deseos inválidos' using errcode = '22023';
  end if;
  update public.wishes
     set position = case when id = p_a then v_pb else v_pa end
   where id in (p_a, p_b);
end $$;

-- ---------------------------------------------------------------------
-- 8. Row Level Security
-- ---------------------------------------------------------------------
alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.wishes   enable row level security;

drop policy if exists settings_read  on public.settings;
drop policy if exists profiles_read  on public.profiles;
drop policy if exists wishes_read    on public.wishes;
drop policy if exists wishes_insert  on public.wishes;
drop policy if exists wishes_update  on public.wishes;
drop policy if exists wishes_delete  on public.wishes;

create policy settings_read on public.settings
  for select to anon, authenticated using (true);

create policy profiles_read on public.profiles
  for select to authenticated using (true);

create policy wishes_read on public.wishes
  for select to authenticated using (true);

-- Dueño (si la edición sigue abierta) o administrador
create policy wishes_insert on public.wishes
  for insert to authenticated
  with check ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin());

create policy wishes_update on public.wishes
  for update to authenticated
  using      ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin())
  with check ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin());

create policy wishes_delete on public.wishes
  for delete to authenticated
  using ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin());

-- ---------------------------------------------------------------------
-- 9. Permisos (mínimo necesario)
-- ---------------------------------------------------------------------
revoke all on public.settings, public.profiles, public.wishes from anon, authenticated;
grant select on public.settings to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.wishes to authenticated;

revoke all on all tables    in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;

revoke execute on function public.wishes_before_write()                  from public, anon, authenticated;
revoke execute on function public.is_admin()                             from public, anon;
revoke execute on function public.edits_locked()                         from public, anon;
revoke execute on function public.app_login_check(text, text)            from public, anon, authenticated;
revoke execute on function public.app_change_password(text, text)        from public, anon;
revoke execute on function public.app_admin_reset_password(uuid, text)   from public, anon;
revoke execute on function public.app_admin_unlock(uuid)                 from public, anon;
revoke execute on function public.swap_wish_positions(uuid, uuid)        from public, anon;

grant execute on function public.is_admin()                           to authenticated;
grant execute on function public.edits_locked()                       to authenticated;
grant execute on function public.app_login_check(text, text)          to service_role;
grant execute on function public.app_change_password(text, text)      to authenticated;
grant execute on function public.app_admin_reset_password(uuid, text) to authenticated;
grant execute on function public.app_admin_unlock(uuid)               to authenticated;
grant execute on function public.swap_wish_positions(uuid, uuid)      to authenticated;

-- ---------------------------------------------------------------------
-- 10. Elegir ícono (igual a 03_iconos.sql)
-- ---------------------------------------------------------------------
create or replace function public.app_set_icon(p_icon text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c_allowed constant text[] := array[
    '🎅', '🤶', '🦌', '⛄', '🎄', '⭐', '🔔', '🎁',
    '🧸', '🕊️', '❄️', '👽', '🐱', '🐶', '🦊', '🐼',
    '🐧', '🦄', '🍪', '🎮', '⚽', '🎸', '🌈', '🚀'
  ];
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if p_icon is null or not (p_icon = any (c_allowed)) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  update public.profiles set icon = p_icon where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.app_set_icon(text) from public, anon;
grant execute on function public.app_set_icon(text) to authenticated;
