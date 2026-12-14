-- =====================================================================
-- Amigos · Creación de usuarios
-- 1) Cambia los nombres y reemplaza cada 'CAMBIAR_...' por la contraseña base
--    (mín. 8 caracteres). Cada persona la cambia en su primer ingreso.
-- 2) Ejecuta en Supabase > SQL Editor DESPUÉS de 01_esquema.sql.
-- 3) NO subas este archivo con contraseñas reales a GitHub.
-- La temática de cada participante ya viene asignada aquí; en su primer ingreso
-- cada uno solo cambia la contraseña y elige su avatar (color o foto).
-- IMPORTANTE: los ids de temática nuevos (percy-jackson, friends, one-piece, cobreloa,
-- stephen-king, hot-wheels) deben estar permitidos en 01_esquema.sql (CHECK de profiles.tema).
-- Para agregar a alguien más después, basta con volver a llamar create_member.
-- =====================================================================

create or replace function amigos_private.create_member(
  p_username       text,
  p_display        text,
  p_password       text,
  p_tema           text,
  p_is_admin       boolean default false,
  p_is_participant boolean default true
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id    uuid := gen_random_uuid();
  v_email text := lower(p_username) || '@amigos.local';
begin
  if char_length(p_password) < 8 then
    raise exception 'La contraseña de % debe tener al menos 8 caracteres', p_username;
  end if;

  -- Usuario de Supabase Auth. Su contraseña interna es aleatoria y nadie la conoce:
  -- el ingreso real pasa siempre por la Edge Function "login-amigos".
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(encode(extensions.gen_random_bytes(32), 'hex'), extensions.gen_salt('bf')),
    now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now()
  );

  -- must_change_password queda en true (valor por defecto): cambia la clave al entrar.
  insert into amigos.profiles (id, username, display_name, tema, is_admin, is_participant)
  values (v_id, lower(p_username), p_display, p_tema, p_is_admin, p_is_participant);

  insert into amigos_private.credentials (user_id, password_hash)
  values (v_id, extensions.crypt(p_password, extensions.gen_salt('bf', 10)));

  return v_id;
end $$;

revoke all on function amigos_private.create_member(text, text, text, text, boolean, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Participantes   usuario   nombre   contraseña base     temática
-- Usuario: solo minúsculas, números y guion bajo (3 a 30).
-- ---------------------------------------------------------------------
select amigos_private.create_member('foster', 'Foster', 'CAMBIAR_foster', 'percy-jackson');
select amigos_private.create_member('cami',   'Cami',   'CAMBIAR_cami',   'friends');
select amigos_private.create_member('dani',   'Dani',   'CAMBIAR_dani',   'one-piece');
select amigos_private.create_member('kevin',  'Kevin',  'CAMBIAR_kevin',  'cobreloa');
select amigos_private.create_member('rodri',  'Rodri',  'CAMBIAR_rodri',  'stephen-king');
select amigos_private.create_member('jose',   'Jose',   'CAMBIAR_jose',   'hot-wheels');

-- Administrador: NO participa (no da ni recibe en el sorteo, no sale en el panel ni en la ruleta).
select amigos_private.create_member('admin', 'Administrador', 'CAMBIAR_admin', 'minimal-oscuro', true, false);
