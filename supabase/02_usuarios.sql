-- =====================================================================
-- Buzón de Navidad · Creación de usuarios
-- 1) Reemplaza cada 'CAMBIAR_...' por la contraseña base (mín. 8 caracteres).
-- 2) Ejecuta en Supabase > SQL Editor.
-- 3) NO subas este archivo con las contraseñas reales a GitHub.
-- Todos deberán cambiar su contraseña en el primer ingreso.
-- =====================================================================

create or replace function private.create_member(
  p_username text,
  p_display  text,
  p_icon     text,
  p_password text,
  p_is_admin boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id    uuid := gen_random_uuid();
  v_email text := lower(p_username) || '@amigosecreto.local';
begin
  if char_length(p_password) < 8 then
    raise exception 'La contraseña de % debe tener al menos 8 caracteres', p_username;
  end if;

  -- Usuario de Supabase Auth. Su contraseña interna es aleatoria y nadie la conoce:
  -- el ingreso real pasa siempre por la Edge Function "login".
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

  insert into public.profiles (id, username, display_name, icon, is_admin, is_participant)
  values (v_id, lower(p_username), p_display, p_icon, p_is_admin, not p_is_admin);

  insert into private.credentials (user_id, password_hash)
  values (v_id, extensions.crypt(p_password, extensions.gen_salt('bf', 10)));

  return v_id;
end $$;

revoke all on function private.create_member(text, text, text, text, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Participantes            usuario               nombre       icono  contraseña base
-- ---------------------------------------------------------------------
select private.create_member('abraham_navidad',   'Abraham',   '🎅', 'CAMBIAR_abraham');
select private.create_member('ceci_navidad',      'Ceci',      '⭐', 'CAMBIAR_ceci');
select private.create_member('paz_navidad',       'Paz',       '🕊️', 'CAMBIAR_paz');
select private.create_member('rodri_navidad',     'Rodri',     '🦌', 'CAMBIAR_rodri');
select private.create_member('xio_navidad',       'Xio',       '❄️', 'CAMBIAR_xio');
select private.create_member('martin_navidad',    'Martín',    '🎄', 'CAMBIAR_martin');
select private.create_member('gonza_navidad',     'Gonza',     '⛄', 'CAMBIAR_gonza');
select private.create_member('karin_navidad',     'Karin',     '🔔', 'CAMBIAR_karin');
select private.create_member('minikarin_navidad', 'Minikarin', '🧸', 'CAMBIAR_minikarin');

-- Administrador (no participa del sorteo, no aparece en la lista de familia)
select private.create_member('admin_navidad', 'Admin', '🛠️', 'CAMBIAR_admin', true);
