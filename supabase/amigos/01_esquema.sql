-- =====================================================================
-- Amigos · Esquema, seguridad (RLS), sorteo y Storage
-- Ejecutar COMPLETO en Supabase > SQL Editor (antes: 04_aislar_navidad.sql).
-- Es idempotente: se puede volver a correr sin perder datos.
-- Después de correrlo: Settings > API > "Exposed schemas" > agregar "amigos".
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- Esquema público de la app (expuesto por la API) y esquema privado (NO expuesto).
create schema if not exists amigos;
create schema if not exists amigos_private;

revoke all on schema amigos_private from public, anon, authenticated;
revoke all on schema amigos         from public, anon;
grant usage on schema amigos to authenticated, service_role;   -- anon: nada

-- Lista ÚNICA de temáticas válidas (la usan el CHECK de profiles.tema y app_set_appearance).
-- Para agregar una temática: añadirla aquí y volver a correr este script.
create or replace function amigos_private.temas_validos()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'percy-jackson','friends','one-piece','cobreloa','stephen-king','hot-wheels',
    'espacio','oceano','bosque','neon','retro80','pastel','fuego','minimal-oscuro'
  ]::text[];
$$;

-- ---------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------

-- Configuración (una sola fila)
create table if not exists amigos.settings (
  id           smallint primary key default 1 check (id = 1),
  draw_at      timestamptz not null,               -- desde aquí se puede sortear/revelar
  drawn_at     timestamptz,                        -- cuándo se ejecutó el sorteo (null = aún no)
  event_at     timestamptz not null,               -- día del intercambio
  edit_lock_at timestamptz not null,               -- desde aquí no se editan listas
  min_amount   integer not null check (min_amount >= 0)
);

-- Fechas de ejemplo: cámbialas desde el panel de administración.
insert into amigos.settings (draw_at, event_at, edit_lock_at, min_amount)
values ('2027-01-15 20:00:00-03', '2027-01-30 20:00:00-03', '2027-01-28 00:00:00-03', 15000)
on conflict (id) do nothing;

-- Perfil de cada usuario
create table if not exists amigos.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  username             text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  display_name         text not null check (char_length(display_name) between 1 and 30),
  tema                 text not null default 'minimal-oscuro',   -- CHECK con nombre más abajo
  avatar_color         text not null default '#6c8cff' check (avatar_color ~ '^#[0-9a-fA-F]{6}$'),
  avatar_path          text check (avatar_path is null or char_length(avatar_path) <= 200),
  is_admin             boolean not null default false,
  is_participant       boolean not null default true,
  must_change_password boolean not null default true,
  setup_done           boolean not null default false,   -- ya eligió temática y avatar
  created_at           timestamptz not null default now()
);

-- CHECK de tema con nombre explícito, para poder reemplazarlo al re-ejecutar el script
-- (también actualiza tablas creadas con la lista antigua de 8 temáticas).
alter table amigos.profiles drop constraint if exists profiles_tema_check;
alter table amigos.profiles add  constraint profiles_tema_check
  check (tema = any (amigos_private.temas_validos()));

-- Deseos: máximo 3 por persona
create table if not exists amigos.wishes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references amigos.profiles (id) on delete cascade,
  position   smallint not null check (position between 1 and 3),
  title      text not null check (char_length(title) between 1 and 80),
  url        text check (url is null or (char_length(url) <= 500 and url ~* '^https://[^\s<>"'']+$')),
  notes      text check (notes is null or char_length(notes) <= 200),
  updated_at timestamptz not null default now(),
  constraint wishes_user_position_key unique (user_id, position) deferrable initially immediate
);

create index if not exists wishes_user_idx on amigos.wishes (user_id);

-- Sorteo: quién le regala a quién. Nadie lo lee directamente (ni el admin).
create table if not exists amigos.assignments (
  giver_id    uuid primary key references amigos.profiles (id) on delete cascade,
  receiver_id uuid not null unique references amigos.profiles (id) on delete cascade,
  revealed_at timestamptz,
  created_at  timestamptz not null default now(),
  constraint assignments_no_self check (giver_id <> receiver_id)
);

-- Contraseñas reales (bcrypt) e intentos fallidos: esquema privado.
create table if not exists amigos_private.credentials (
  user_id       uuid primary key references amigos.profiles (id) on delete cascade,
  password_hash text not null,
  updated_at    timestamptz not null default now()
);

create table if not exists amigos_private.login_attempts (
  username     text primary key,
  failed_count smallint not null default 0,
  locked_until timestamptz
);

-- ---------------------------------------------------------------------
-- 2. Normalización de deseos
-- ---------------------------------------------------------------------
create or replace function amigos.wishes_before_write()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.title      := btrim(new.title);
  new.notes      := nullif(btrim(coalesce(new.notes, '')), '');
  new.url        := nullif(btrim(coalesce(new.url, '')), '');
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists wishes_before_write on amigos.wishes;
create trigger wishes_before_write
before insert or update on amigos.wishes
for each row execute function amigos.wishes_before_write();

-- ---------------------------------------------------------------------
-- 3. Funciones auxiliares
--    es_miembro(): existe perfil en amigos.profiles con id = auth.uid().
--    TODAS las políticas la exigen, así un usuario de Navidad no lee Amigos.
-- ---------------------------------------------------------------------
create or replace function amigos.es_miembro()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from amigos.profiles p where p.id = (select auth.uid()));
$$;

create or replace function amigos.es_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from amigos.profiles p where p.id = (select auth.uid())), false);
$$;

create or replace function amigos.edits_locked()
returns boolean language sql stable security definer set search_path = '' as $$
  select now() >= (select s.edit_lock_at from amigos.settings s where s.id = 1);
$$;

-- Hora del servidor (para que el contador no dependa del reloj del teléfono)
create or replace function amigos.app_ahora()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when amigos.es_miembro() then now() end;
$$;

-- ---------------------------------------------------------------------
-- 4. Bloqueo de intentos: 3 fallos => 5 minutos (igual que Navidad)
-- ---------------------------------------------------------------------
create or replace function amigos_private.active_lock(p_username text)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_until timestamptz;
begin
  insert into amigos_private.login_attempts (username) values (p_username)
  on conflict (username) do nothing;

  select a.locked_until into v_until
  from amigos_private.login_attempts a
  where a.username = p_username
  for update;                                   -- evita carreras entre intentos simultáneos

  if v_until is not null and v_until > now() then
    return v_until;
  end if;
  return null;
end $$;

create or replace function amigos_private.register_failure(p_username text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_count smallint;
  v_until timestamptz;
  c_max   constant smallint := 3;
begin
  update amigos_private.login_attempts
     set failed_count = failed_count + 1, locked_until = null
   where username = p_username
  returning failed_count into v_count;

  if v_count >= c_max then
    v_until := now() + interval '5 minutes';
    update amigos_private.login_attempts
       set failed_count = 0, locked_until = v_until
     where username = p_username;
    return jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_until);
  end if;

  return jsonb_build_object('ok', false, 'error', 'invalid', 'remaining', c_max - v_count);
end $$;

create or replace function amigos_private.clear_failures(p_username text)
returns void language sql security definer set search_path = '' as $$
  delete from amigos_private.login_attempts where username = p_username;
$$;

-- ---------------------------------------------------------------------
-- 5. Login (solo lo llama la Edge Function login-amigos con service_role)
-- ---------------------------------------------------------------------
create or replace function amigos.app_login_check(p_username text, p_password text)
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

  v_until := amigos_private.active_lock(p_username);
  if v_until is not null then
    return jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_until);
  end if;

  select p.id, c.password_hash, u.email
    into v_id, v_hash, v_email
    from amigos.profiles p
    join amigos_private.credentials c on c.user_id = p.id
    join auth.users u                 on u.id = p.id
   where p.username = p_username;

  if v_id is null then
    -- Mismo costo de tiempo aunque el usuario no exista
    perform extensions.crypt(p_password, extensions.gen_salt('bf', 10));
    return amigos_private.register_failure(p_username);
  end if;

  if v_hash <> extensions.crypt(p_password, v_hash) then
    return amigos_private.register_failure(p_username);
  end if;

  perform amigos_private.clear_failures(p_username);
  return jsonb_build_object('ok', true, 'user_id', v_id, 'email', v_email);
end $$;

-- ---------------------------------------------------------------------
-- 6. Cambio de contraseña (usuario conectado)
-- ---------------------------------------------------------------------
create or replace function amigos.app_change_password(p_current text, p_new text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid      uuid := auth.uid();
  v_username text;
  v_hash     text;
  v_until    timestamptz;
begin
  if v_uid is null or not amigos.es_miembro() then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;
  if p_new is null or char_length(p_new) not between 8 and 72 then
    return jsonb_build_object('ok', false, 'error', 'weak');
  end if;
  if p_new = p_current then
    return jsonb_build_object('ok', false, 'error', 'same');
  end if;

  select p.username, c.password_hash into v_username, v_hash
    from amigos.profiles p
    join amigos_private.credentials c on c.user_id = p.id
   where p.id = v_uid;

  if v_username is null then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  v_until := amigos_private.active_lock(v_username);
  if v_until is not null then
    return jsonb_build_object('ok', false, 'error', 'locked', 'locked_until', v_until);
  end if;

  if p_current is null or v_hash <> extensions.crypt(p_current, v_hash) then
    return amigos_private.register_failure(v_username);
  end if;

  update amigos_private.credentials
     set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)),
         updated_at    = now()
   where user_id = v_uid;

  update amigos.profiles set must_change_password = false where id = v_uid;
  perform amigos_private.clear_failures(v_username);

  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- 7. Apariencia (temática y avatar). Sin UPDATE directo sobre profiles.
--    p_user_id null = uno mismo; otro usuario solo si es admin.
--    Parámetros null = "no cambiar". p_clear_avatar = quitar la foto.
-- ---------------------------------------------------------------------
create or replace function amigos.app_set_appearance(
  p_user_id      uuid,
  p_tema         text,
  p_color        text,
  p_avatar_path  text,
  p_clear_avatar boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me     uuid := auth.uid();
  v_target uuid;
begin
  if v_me is null or not amigos.es_miembro() then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  v_target := coalesce(p_user_id, v_me);
  if v_target <> v_me and not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if not exists (select 1 from amigos.profiles where id = v_target) then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  -- La temática la asigna el administrador: un participante no puede cambiarla por la API.
  if p_tema is not null and not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_tema is not null and not (p_tema = any (amigos_private.temas_validos())) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if p_color is not null and p_color !~ '^#[0-9a-fA-F]{6}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  -- La foto debe estar en la carpeta del dueño: <uid>/<nombre>.<ext>
  if p_avatar_path is not null and
     p_avatar_path !~ ('^' || v_target::text || '/[A-Za-z0-9_-]{8,64}\.(webp|jpg|jpeg|png)$') then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  update amigos.profiles
     set tema         = coalesce(p_tema, tema),
         avatar_color = coalesce(lower(p_color), avatar_color),
         avatar_path  = case
                          when p_avatar_path is not null then p_avatar_path
                          when coalesce(p_clear_avatar, false) then null
                          else avatar_path
                        end,
         setup_done   = case when v_target = v_me then true else setup_done end
   where id = v_target;

  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------------
-- 8. Algoritmo del sorteo
--    Baraja los ids y cada uno le da al siguiente del ciclo (el último al primero).
--    Con 2 o más personas es siempre un desarreglo válido: nadie se saca a sí
--    mismo y cada uno da y recibe exactamente una vez.
--    (Lo usan el sorteo real y 03_pruebas_sorteo.sql.)
-- ---------------------------------------------------------------------
create or replace function amigos_private.generar_desarreglo(p_ids uuid[])
returns table (giver_id uuid, receiver_id uuid)
language plpgsql volatile set search_path = '' as $$
declare
  v_n    integer := coalesce(array_length(p_ids, 1), 0);
  v_perm uuid[];
begin
  if v_n < 2 then
    raise exception 'Se necesitan al menos 2 participantes' using errcode = '22023';
  end if;
  if (select count(distinct x) from unnest(p_ids) x) <> v_n or exists (select 1 from unnest(p_ids) x where x is null) then
    raise exception 'La lista de participantes tiene repetidos o nulos' using errcode = '22023';
  end if;

  -- Barajar con bytes aleatorios criptográficos (pgcrypto)
  select array_agg(x order by extensions.gen_random_bytes(8)) into v_perm from unnest(p_ids) x;

  return query
    select v_perm[i], v_perm[case when i = v_n then 1 else i + 1 end]
      from generate_series(1, v_n) i;
end $$;

-- Ejecuta el sorteo real. Siempre bajo un bloqueo para evitar carreras.
create or replace function amigos_private.ejecutar_sorteo()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_drawn timestamptz;
  v_ids   uuid[];
begin
  perform pg_advisory_xact_lock(hashtext('amigos.sorteo'));

  select s.drawn_at into v_drawn from amigos.settings s where s.id = 1 for update;
  if v_drawn is not null then
    return;                                      -- otro proceso ya sorteó
  end if;

  select array_agg(p.id) into v_ids from amigos.profiles p where p.is_participant;
  if coalesce(array_length(v_ids, 1), 0) < 2 then
    raise exception 'Se necesitan al menos 2 participantes' using errcode = '22023';
  end if;

  delete from amigos.assignments where true;
  insert into amigos.assignments (giver_id, receiver_id)
  select g.giver_id, g.receiver_id from amigos_private.generar_desarreglo(v_ids) g;

  update amigos.settings set drawn_at = now() where id = 1;
end $$;

-- ---------------------------------------------------------------------
-- 9. "Mira quién te salió": devuelve SOLO el receptor de quien llama.
--    Si ya pasó draw_at y nadie ha sorteado, sortea (con bloqueo).
-- ---------------------------------------------------------------------
create or replace function amigos.app_mi_amigo_secreto()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_draw  timestamptz;
  v_drawn timestamptz;
  v_recv  uuid;
  r       record;
begin
  if v_uid is null or not amigos.es_miembro() then
    return jsonb_build_object('ok', false, 'error', 'auth');
  end if;

  -- Mismo bloqueo que usan ejecutar_sorteo y rehacer: así "revelar" y "rehacer" nunca se cruzan.
  -- Se toma SIEMPRE, antes de leer drawn_at y antes de marcar revealed_at.
  perform pg_advisory_xact_lock(hashtext('amigos.sorteo'));

  select s.draw_at, s.drawn_at into v_draw, v_drawn from amigos.settings s where s.id = 1;
  if now() < v_draw then
    return jsonb_build_object('ok', false, 'error', 'too_early', 'draw_at', v_draw);
  end if;

  if not exists (select 1 from amigos.profiles where id = v_uid and is_participant) then
    return jsonb_build_object('ok', false, 'error', 'not_participant');
  end if;

  if v_drawn is null then
    if (select count(*) from amigos.profiles where is_participant) < 2 then
      return jsonb_build_object('ok', false, 'error', 'few_participants');
    end if;
    perform amigos_private.ejecutar_sorteo();
  end if;

  update amigos.assignments
     set revealed_at = coalesce(revealed_at, now())
   where giver_id = v_uid
  returning receiver_id into v_recv;

  if v_recv is null then
    return jsonb_build_object('ok', false, 'error', 'no_assignment');
  end if;

  select p.id, p.display_name, p.avatar_color, p.avatar_path, p.tema into r
    from amigos.profiles p where p.id = v_recv;

  return jsonb_build_object('ok', true, 'receiver', jsonb_build_object(
    'id', r.id, 'display_name', r.display_name, 'avatar_color', r.avatar_color,
    'avatar_path', r.avatar_path, 'tema', r.tema));
end $$;

-- ---------------------------------------------------------------------
-- 10. Funciones de administrador
-- ---------------------------------------------------------------------
create or replace function amigos.app_admin_reset_password(p_user_id uuid, p_new text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_username text;
begin
  if not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_new is null or char_length(p_new) not between 8 and 72 then
    return jsonb_build_object('ok', false, 'error', 'weak');
  end if;

  select username into v_username from amigos.profiles where id = p_user_id;
  if v_username is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;

  update amigos_private.credentials
     set password_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)),
         updated_at    = now()
   where user_id = p_user_id;

  update amigos.profiles set must_change_password = true where id = p_user_id;
  perform amigos_private.clear_failures(v_username);
  return jsonb_build_object('ok', true);
end $$;

create or replace function amigos.app_admin_unlock(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_username text;
begin
  if not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select username into v_username from amigos.profiles where id = p_user_id;
  if v_username is null then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  perform amigos_private.clear_failures(v_username);
  return jsonb_build_object('ok', true);
end $$;

-- Marcar participante. Con el sorteo hecho primero hay que rehacerlo.
create or replace function amigos.app_admin_set_participant(p_user_id uuid, p_value boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_value is null then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtext('amigos.sorteo'));   -- antes de leer drawn_at
  if exists (select 1 from amigos.settings where id = 1 and drawn_at is not null) then
    return jsonb_build_object('ok', false, 'error', 'drawn');
  end if;
  update amigos.profiles set is_participant = p_value where id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Fechas y monto. Con el sorteo hecho no se puede mover draw_at (primero rehacer).
create or replace function amigos.app_admin_set_settings(
  p_draw_at timestamptz, p_event_at timestamptz, p_edit_lock_at timestamptz, p_min_amount integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_drawn timestamptz; v_old_draw timestamptz;
begin
  if not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if p_draw_at is null or p_event_at is null or p_edit_lock_at is null
     or p_min_amount is null or p_min_amount < 0 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  perform pg_advisory_xact_lock(hashtext('amigos.sorteo'));   -- antes de leer drawn_at
  select drawn_at, draw_at into v_drawn, v_old_draw from amigos.settings where id = 1 for update;
  if v_drawn is not null and p_draw_at <> v_old_draw then
    return jsonb_build_object('ok', false, 'error', 'drawn');
  end if;

  update amigos.settings
     set draw_at = p_draw_at, event_at = p_event_at,
         edit_lock_at = p_edit_lock_at, min_amount = p_min_amount
   where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- Rehacer el sorteo: solo si NADIE ha revelado todavía.
create or replace function amigos.app_admin_rehacer_sorteo()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_redrawn boolean := false;
begin
  if not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  perform pg_advisory_xact_lock(hashtext('amigos.sorteo'));

  if exists (select 1 from amigos.assignments where revealed_at is not null) then
    return jsonb_build_object('ok', false, 'error', 'revealed');
  end if;

  -- Defensa extra: solo se borran filas sin revelar y, si queda alguna, se aborta todo.
  delete from amigos.assignments where revealed_at is null;
  if exists (select 1 from amigos.assignments) then
    raise exception 'No se puede rehacer: hay asignaciones reveladas' using errcode = '55000';
  end if;
  update amigos.settings set drawn_at = null where id = 1;

  -- Si ya pasó la hora, se sortea de nuevo de inmediato; si no, se hará a la hora fijada.
  if now() >= (select draw_at from amigos.settings where id = 1)
     and (select count(*) from amigos.profiles where is_participant) >= 2 then
    perform amigos_private.ejecutar_sorteo();
    v_redrawn := true;
  end if;

  return jsonb_build_object('ok', true, 'redrawn', v_redrawn);
end $$;

-- Quién ya reveló (sí/no). NUNCA devuelve a quién le salió quién.
create or replace function amigos.app_admin_estado_reveladas()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_estado jsonb; v_drawn timestamptz;
begin
  if not amigos.es_admin() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select drawn_at into v_drawn from amigos.settings where id = 1;
  select coalesce(jsonb_object_agg(p.id::text,
           coalesce((select a.revealed_at is not null from amigos.assignments a where a.giver_id = p.id), false)),
         '{}'::jsonb)
    into v_estado
    from amigos.profiles p where p.is_participant;
  return jsonb_build_object('ok', true, 'drawn', v_drawn is not null, 'estado', v_estado);
end $$;

-- ---------------------------------------------------------------------
-- 11. Reordenar deseos (respeta RLS: security invoker)
-- ---------------------------------------------------------------------
create or replace function amigos.swap_wish_positions(p_a uuid, p_b uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  v_pa smallint; v_pb smallint;
  v_ua uuid;     v_ub uuid;
begin
  select position, user_id into v_pa, v_ua from amigos.wishes where id = p_a;
  select position, user_id into v_pb, v_ub from amigos.wishes where id = p_b;
  if v_pa is null or v_pb is null or v_ua <> v_ub then
    raise exception 'Deseos inválidos' using errcode = '22023';
  end if;
  update amigos.wishes
     set position = case when id = p_a then v_pb else v_pa end
   where id in (p_a, p_b);
end $$;

-- ---------------------------------------------------------------------
-- 12. Row Level Security: todo exige es_miembro()
-- ---------------------------------------------------------------------
alter table amigos.settings    enable row level security;
alter table amigos.profiles    enable row level security;
alter table amigos.wishes      enable row level security;
alter table amigos.assignments enable row level security;   -- sin lectura para nadie
alter table amigos_private.credentials    enable row level security;
alter table amigos_private.login_attempts enable row level security;

drop policy if exists settings_read           on amigos.settings;
drop policy if exists profiles_read           on amigos.profiles;
drop policy if exists wishes_read             on amigos.wishes;
drop policy if exists wishes_insert           on amigos.wishes;
drop policy if exists wishes_update           on amigos.wishes;
drop policy if exists wishes_delete           on amigos.wishes;
drop policy if exists assignments_sin_acceso  on amigos.assignments;

create policy settings_read on amigos.settings
  for select to authenticated using (amigos.es_miembro());

create policy profiles_read on amigos.profiles
  for select to authenticated using (amigos.es_miembro());

create policy wishes_read on amigos.wishes
  for select to authenticated using (amigos.es_miembro());

-- Dueño (si la edición sigue abierta) o administrador (moderación)
create policy wishes_insert on amigos.wishes
  for insert to authenticated
  with check (amigos.es_miembro()
              and ((user_id = (select auth.uid()) and not amigos.edits_locked()) or amigos.es_admin()));

create policy wishes_update on amigos.wishes
  for update to authenticated
  using      (amigos.es_miembro()
              and ((user_id = (select auth.uid()) and not amigos.edits_locked()) or amigos.es_admin()))
  with check (amigos.es_miembro()
              and ((user_id = (select auth.uid()) and not amigos.edits_locked()) or amigos.es_admin()));

create policy wishes_delete on amigos.wishes
  for delete to authenticated
  using (amigos.es_miembro()
         and ((user_id = (select auth.uid()) and not amigos.edits_locked()) or amigos.es_admin()));

-- assignments: política que niega todo (el acceso es solo por funciones SECURITY DEFINER)
create policy assignments_sin_acceso on amigos.assignments
  for all to authenticated using (false) with check (false);

-- ---------------------------------------------------------------------
-- 13. Permisos (mínimo necesario). anon no recibe nada.
-- ---------------------------------------------------------------------
revoke all on all tables    in schema amigos         from public, anon, authenticated;
revoke all on all functions in schema amigos         from public, anon, authenticated;
revoke all on all tables    in schema amigos_private from public, anon, authenticated;
revoke all on all functions in schema amigos_private from public, anon, authenticated;

grant select on amigos.settings, amigos.profiles to authenticated;
grant select, insert, update, delete on amigos.wishes to authenticated;
-- assignments: sin ningún permiso para authenticated ni anon.

grant execute on function amigos.es_miembro()                          to authenticated;
grant execute on function amigos.es_admin()                            to authenticated;
grant execute on function amigos.edits_locked()                        to authenticated;
grant execute on function amigos.app_ahora()                           to authenticated;
grant execute on function amigos.app_login_check(text, text)           to service_role;
grant execute on function amigos.app_change_password(text, text)       to authenticated;
grant execute on function amigos.app_set_appearance(uuid, text, text, text, boolean) to authenticated;
grant execute on function amigos.app_mi_amigo_secreto()                to authenticated;
grant execute on function amigos.app_admin_reset_password(uuid, text)  to authenticated;
grant execute on function amigos.app_admin_unlock(uuid)                to authenticated;
grant execute on function amigos.app_admin_set_participant(uuid, boolean) to authenticated;
grant execute on function amigos.app_admin_set_settings(timestamptz, timestamptz, timestamptz, integer) to authenticated;
grant execute on function amigos.app_admin_rehacer_sorteo()            to authenticated;
grant execute on function amigos.app_admin_estado_reveladas()          to authenticated;
grant execute on function amigos.swap_wish_positions(uuid, uuid)       to authenticated;

-- ---------------------------------------------------------------------
-- 14. Storage: bucket 'amigos-avatares'
--     Público de lectura (las fotos se piden con <img>, sin tokens) pero con
--     nombres de archivo aleatorios (uuid) imposibles de adivinar. Subir, borrar
--     y listar exige ser miembro; cada uno solo en su carpeta <uid>/ (admin: todas).
--     Límite 2 MB y solo jpeg/png/webp, definidos en el bucket.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('amigos-avatares', 'amigos-avatares', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
   set public = excluded.public,
       file_size_limit = excluded.file_size_limit,
       allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists amigos_avatares_leer   on storage.objects;
drop policy if exists amigos_avatares_subir  on storage.objects;
drop policy if exists amigos_avatares_borrar on storage.objects;

create policy amigos_avatares_leer on storage.objects
  for select to authenticated
  using (bucket_id = 'amigos-avatares' and amigos.es_miembro());

create policy amigos_avatares_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'amigos-avatares' and amigos.es_miembro()
    -- nombre exacto que sube amigos/js/api.js: <uid>/<uuid>.<webp|jpg>
    and name ~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{8,64}\.(webp|jpg|jpeg|png)$'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or amigos.es_admin())
  );

create policy amigos_avatares_borrar on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'amigos-avatares' and amigos.es_miembro()
    and ((storage.foldername(name))[1] = (select auth.uid())::text or amigos.es_admin())
  );
