-- =====================================================================
-- Buzón de Navidad · Permite que cada persona elija su ícono
-- Ejecutar en Supabase > SQL Editor (si ya corriste 01 y 02).
-- La lista debe coincidir con ICONS en js/iconos.js.
-- =====================================================================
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
