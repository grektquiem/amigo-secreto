// Acceso a Supabase. supabase-js usa consultas parametrizadas: no se arma SQL con texto.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from '../../js/config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'buzon-navidad-sesion',
  },
});

/** Login a través de la Edge Function (con bloqueo por intentos). */
export async function login(username, password) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    return { ok: false, error: 'network' };
  }

  let data = {};
  try { data = await res.json(); } catch { /* sin cuerpo */ }

  if (res.ok && data.access_token) {
    const { error } = await sb.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    return error ? { ok: false, error: 'server' } : { ok: true };
  }
  return {
    ok: false,
    error: data.error || 'server',
    remaining: data.remaining ?? null,
    lockedUntil: data.locked_until ?? null,
  };
}

export async function logout() {
  await sb.auth.signOut();
}

export async function getSession() {
  const { data } = await sb.auth.getSession();
  return data.session;
}

export async function loadAll() {
  const [settings, profiles, wishes] = await Promise.all([
    sb.from('settings').select('event_at, edit_lock_at, min_amount').eq('id', 1).single(),
    sb.from('profiles').select('id, username, display_name, icon, is_admin, is_participant, must_change_password'),
    sb.from('wishes').select('id, user_id, position, title, url, notes, updated_at').order('position'),
  ]);
  const error = settings.error || profiles.error || wishes.error;
  if (error) throw error;
  return { settings: settings.data, profiles: profiles.data, wishes: wishes.data };
}

export async function loadWishes() {
  const { data, error } = await sb
    .from('wishes')
    .select('id, user_id, position, title, url, notes, updated_at')
    .order('position');
  if (error) throw error;
  return data;
}

export async function saveWish({ id, user_id, position, title, url, notes }) {
  if (id) {
    return sb.from('wishes').update({ title, url, notes }).eq('id', id);
  }
  return sb.from('wishes').insert({ user_id, position, title, url, notes });
}

export function deleteWish(id) {
  return sb.from('wishes').delete().eq('id', id);
}

export function moveWishTo(id, position) {
  return sb.from('wishes').update({ position }).eq('id', id);
}

export function swapWishes(a, b) {
  return sb.rpc('swap_wish_positions', { p_a: a, p_b: b });
}

export async function changePassword(current, next) {
  const { data, error } = await sb.rpc('app_change_password', { p_current: current, p_new: next });
  return error ? { ok: false, error: 'server' } : data;
}

export async function adminResetPassword(userId, next) {
  const { data, error } = await sb.rpc('app_admin_reset_password', { p_user_id: userId, p_new: next });
  return error ? { ok: false, error: 'server' } : data;
}

export async function adminUnlock(userId) {
  const { data, error } = await sb.rpc('app_admin_unlock', { p_user_id: userId });
  return error ? { ok: false, error: 'server' } : data;
}

export async function setIcon(icon) {
  const { data, error } = await sb.rpc('app_set_icon', { p_icon: icon });
  return error ? { ok: false, error: 'server' } : data;
}
