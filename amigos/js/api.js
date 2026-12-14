// Acceso a Supabase para Amigos. supabase-js usa consultas parametrizadas: no se arma SQL con texto.
// Mismo proyecto que Navidad (URL y clave pública vienen de ../../js/config.js), pero:
//  - esquema por defecto "amigos"
//  - sesión guardada con otra clave ('amigos-sesion'), para no pisar la de Navidad.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from '../../js/config.js';

export const demoInfo = null;               // en modo demo, demo.js entrega los datos de ejemplo
export const BUCKET = 'amigos-avatares';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  db: { schema: 'amigos' },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'amigos-sesion',
  },
});

const COLS_PERFIL =
  'id, username, display_name, tema, avatar_color, avatar_path, is_admin, is_participant, must_change_password, setup_done';
const COLS_DESEO = 'id, user_id, position, title, url, notes, updated_at';

/** Login a través de la Edge Function login-amigos (con bloqueo por intentos). */
export async function login(username, password) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/login-amigos`, {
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
  return data.session ? { user: { id: data.session.user.id } } : null;
}

export async function loadAll() {
  const [settings, profiles, wishes, ahora] = await Promise.all([
    sb.from('settings').select('draw_at, drawn_at, event_at, edit_lock_at, min_amount').eq('id', 1).single(),
    sb.from('profiles').select(COLS_PERFIL),
    sb.from('wishes').select(COLS_DESEO).order('position'),
    sb.rpc('app_ahora'),
  ]);
  const error = settings.error || profiles.error || wishes.error;
  if (error) throw error;
  const servidor = ahora.data ? new Date(ahora.data).getTime() : Date.now();
  return {
    settings: settings.data,
    profiles: profiles.data,
    wishes: wishes.data,
    offsetMs: servidor - Date.now(),        // para que el contador use la hora del servidor
  };
}

export async function loadWishes() {
  const { data, error } = await sb.from('wishes').select(COLS_DESEO).order('position');
  if (error) throw error;
  return data;
}

export async function saveWish({ id, user_id, position, title, url, notes }) {
  if (id) return sb.from('wishes').update({ title, url, notes }).eq('id', id);
  return sb.from('wishes').insert({ user_id, position, title, url, notes });
}

export function deleteWish(id) {
  return sb.from('wishes').delete().eq('id', id);
}

export function moveWish(id, position) {
  return sb.from('wishes').update({ position }).eq('id', id);
}

export function swapWishes(a, b) {
  return sb.rpc('swap_wish_positions', { p_a: a, p_b: b });
}

const rpc = async (nombre, args) => {
  const { data, error } = await sb.rpc(nombre, args);
  return error ? { ok: false, error: 'server' } : data;
};

export const changePassword = (current, next) =>
  rpc('app_change_password', { p_current: current, p_new: next });

/** Cambia temática y/o avatar. userId null = uno mismo. Los campos undefined/null no se tocan. */
export const setAppearance = ({ userId = null, tema = null, color = null, avatarPath = null, clearAvatar = false }) =>
  rpc('app_set_appearance', {
    p_user_id: userId, p_tema: tema, p_color: color, p_avatar_path: avatarPath, p_clear_avatar: clearAvatar,
  });

/** Sube la foto (ya redimensionada) a <userId>/<uuid>.<ext>. Devuelve { ok, path }. */
export async function uploadAvatar(userId, blob, ext) {
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, {
    contentType: blob.type,
    upsert: false,
    cacheControl: '31536000',
  });
  return error ? { ok: false, error: 'upload' } : { ok: true, path };
}

/** Borra un archivo de avatar (mejor esfuerzo; si falla no es grave). */
export async function borrarAvatar(path) {
  if (!path) return;
  await sb.storage.from(BUCKET).remove([path]);
}

export function avatarUrl(path) {
  if (!path) return null;
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export const miAmigoSecreto = () => rpc('app_mi_amigo_secreto');

export const adminResetPassword = (userId, next) =>
  rpc('app_admin_reset_password', { p_user_id: userId, p_new: next });
export const adminUnlock = (userId) => rpc('app_admin_unlock', { p_user_id: userId });
export const adminSetParticipant = (userId, value) =>
  rpc('app_admin_set_participant', { p_user_id: userId, p_value: value });
export const adminSetSettings = ({ drawAt, eventAt, editLockAt, minAmount }) =>
  rpc('app_admin_set_settings', {
    p_draw_at: drawAt, p_event_at: eventAt, p_edit_lock_at: editLockAt, p_min_amount: minAmount,
  });
export const adminRehacerSorteo = () => rpc('app_admin_rehacer_sorteo');
export const adminEstadoReveladas = () => rpc('app_admin_estado_reveladas');
