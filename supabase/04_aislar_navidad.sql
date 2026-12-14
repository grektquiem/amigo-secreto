-- =====================================================================
-- Buzón de Navidad · Aislar los datos de Navidad de los usuarios de Amigos
-- Ejecutar ANTES de crear la app Amigos (Supabase > SQL Editor).
--
-- Problema: las políticas de Navidad dicen "cualquier autenticado lee todo".
-- Como Amigos usa el mismo proyecto de Supabase Auth, un usuario de Amigos
-- estaría autenticado y podría leer public.profiles / wishes / settings.
--
-- Solución: exigir que exista un perfil en public.profiles con id = auth.uid().
-- No toca datos ni tablas: solo reemplaza políticas (por nombre) y agrega una función.
--
-- Efecto en la app de Navidad: ninguno para sus usuarios. La lectura anónima de
-- public.settings (que permitía "anon") deja de estar disponible; la app de Navidad
-- solo lee settings después de iniciar sesión (js/app.js > loadAll).
--
-- CÓMO REVERTIR: ver el bloque "REVERTIR" al final del archivo.
-- =====================================================================

begin;

-- ¿El usuario conectado es de Navidad? (security definer: evita recursión con RLS)
create or replace function public.es_miembro_navidad()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()));
$$;

revoke execute on function public.es_miembro_navidad() from public, anon;
grant  execute on function public.es_miembro_navidad() to authenticated;

-- Reemplazo de políticas (mismos nombres que en 01_esquema.sql)
drop policy if exists settings_read on public.settings;
drop policy if exists profiles_read on public.profiles;
drop policy if exists wishes_read   on public.wishes;
drop policy if exists wishes_insert on public.wishes;
drop policy if exists wishes_update on public.wishes;
drop policy if exists wishes_delete on public.wishes;

create policy settings_read on public.settings
  for select to authenticated using (public.es_miembro_navidad());

create policy profiles_read on public.profiles
  for select to authenticated using (public.es_miembro_navidad());

create policy wishes_read on public.wishes
  for select to authenticated using (public.es_miembro_navidad());

create policy wishes_insert on public.wishes
  for insert to authenticated
  with check (public.es_miembro_navidad()
              and ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin()));

create policy wishes_update on public.wishes
  for update to authenticated
  using      (public.es_miembro_navidad()
              and ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin()))
  with check (public.es_miembro_navidad()
              and ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin()));

create policy wishes_delete on public.wishes
  for delete to authenticated
  using (public.es_miembro_navidad()
         and ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin()));

commit;

-- =====================================================================
-- REVERTIR (copiar y ejecutar para volver al estado original de 01_esquema.sql)
-- =====================================================================
-- begin;
--
-- drop policy if exists settings_read on public.settings;
-- drop policy if exists profiles_read on public.profiles;
-- drop policy if exists wishes_read   on public.wishes;
-- drop policy if exists wishes_insert on public.wishes;
-- drop policy if exists wishes_update on public.wishes;
-- drop policy if exists wishes_delete on public.wishes;
--
-- create policy settings_read on public.settings
--   for select to anon, authenticated using (true);
-- create policy profiles_read on public.profiles
--   for select to authenticated using (true);
-- create policy wishes_read on public.wishes
--   for select to authenticated using (true);
-- create policy wishes_insert on public.wishes
--   for insert to authenticated
--   with check ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin());
-- create policy wishes_update on public.wishes
--   for update to authenticated
--   using      ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin())
--   with check ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin());
-- create policy wishes_delete on public.wishes
--   for delete to authenticated
--   using ((user_id = (select auth.uid()) and not public.edits_locked()) or public.is_admin());
--
-- drop function if exists public.es_miembro_navidad();
--
-- commit;
