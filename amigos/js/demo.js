// Modo demostración (?demo=1): reemplaza a api.js con datos en memoria.
// No usa Supabase ni red. No hay contraseñas reales: la clave de todos es "demo".
// Expone las mismas funciones que api.js. El sorteo ocurre ~20 s después de abrir la página.
// Sin acceso al DOM al cargar el módulo (generarDesarreglo se prueba en Node).

export const demoInfo = {
  clave: 'demo',
  usuarios: ['admin', 'foster', 'cami', 'dani', 'kevin', 'rodri', 'jose'],
};
export const BUCKET = 'demo';

const SEGUNDOS_HASTA_SORTEO = 20;
const ahora = () => Date.now();
const esperar = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const copia = (x) => JSON.parse(JSON.stringify(x));

// ---- Algoritmo del sorteo (igual al de SQL): barajar y asignar al siguiente del ciclo ----
export function generarDesarreglo(ids, azar = Math.random) {
  if (ids.length < 2) throw new Error('Se necesitan al menos 2 participantes');
  const perm = [...ids];
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  return perm.map((giver, i) => ({ giver, receiver: perm[(i + 1) % perm.length] }));
}

// ---- Datos de ejemplo ----
const perfil = (username, display_name, tema, avatar_color, extra = {}) => ({
  id: `demo-${username}`, username, display_name, tema, avatar_color, avatar_path: null,
  is_admin: false, is_participant: true, must_change_password: false, setup_done: true, ...extra,
});

const db = {
  profiles: [
    // Administrador: no participa del sorteo
    perfil('admin', 'Administrador', 'minimal-oscuro', '#8b8d98', { is_admin: true, is_participant: false }),
    perfil('foster', 'Foster', 'percy-jackson', '#6c8cff'),   // color por defecto de la BD: arte de su temática
    perfil('cami', 'Cami', 'friends', '#6c8cff', { avatar_path: 'data:foto-demo' }),
    perfil('dani', 'Dani', 'one-piece', '#6c8cff'),
    perfil('kevin', 'Kevin', 'cobreloa', '#6c8cff'),
    perfil('rodri', 'Rodri', 'stephen-king', '#6c8cff'),
    // Primer ingreso: cambia la clave y elige avatar (la temática ya viene asignada, sin mostrarse)
    perfil('jose', 'Jose', 'hot-wheels', '#6c8cff', { must_change_password: true, setup_done: false }),
  ],
  wishes: [],
  settings: {
    draw_at: new Date(ahora() + SEGUNDOS_HASTA_SORTEO * 1000).toISOString(),
    drawn_at: null,
    event_at: new Date(ahora() + 14 * 86400000).toISOString(),
    edit_lock_at: new Date(ahora() + 7 * 86400000).toISOString(),
    min_amount: 15000,
  },
  assignments: [],            // { giver, receiver, revealed }
  intentos: {},               // username -> { fallos, hasta }
  sesion: null,
};

let nextId = 1;
const deseo = (user, position, title, url, notes) => ({
  id: `demo-w${nextId++}`, user_id: `demo-${user}`, position, title, url: url || null, notes: notes || null,
  updated_at: new Date().toISOString(),
});
db.wishes.push(
  deseo('foster', 1, 'Libro de mitología griega', 'https://example.com/mitologia', 'Tapa dura'),
  deseo('foster', 2, 'Botella térmica azul'),
  deseo('cami', 1, 'Set de tazas de café', 'https://example.com/tazas'),
  deseo('cami', 2, 'Marco de fotos amarillo'),
  deseo('cami', 3, 'Velas aromáticas'),
  deseo('dani', 1, 'Mapa del mundo para colgar', 'https://example.com/mapa', 'Estilo antiguo'),
  deseo('dani', 2, 'Sombrero de paja'),
  deseo('kevin', 1, 'Bufanda de fútbol', 'https://example.com/bufanda'),
  deseo('kevin', 2, 'Balón de cancha'),
  deseo('rodri', 1, 'Novela de aventuras', 'https://example.com/novela', 'Cualquiera de bolsillo'),
  deseo('jose', 1, 'Autitos de colección', 'https://example.com/autitos'),
  deseo('jose', 2, 'Pista de carreras'),
);

const sesionActual = () => db.profiles.find((p) => p.id === db.sesion) || null;
const bloqueado = () => db.settings.edit_lock_at && ahora() >= new Date(db.settings.edit_lock_at).getTime();
const esAdmin = () => !!sesionActual()?.is_admin;

// ---- Sesión ----
export async function login(username, password) {
  await esperar();
  const u = String(username || '').trim().toLowerCase();
  const reg = (db.intentos[u] ||= { fallos: 0, hasta: 0 });
  if (reg.hasta > ahora()) {
    return { ok: false, error: 'locked', lockedUntil: new Date(reg.hasta).toISOString() };
  }
  const p = db.profiles.find((x) => x.username === u);
  if (!p || password !== demoInfo.clave) {
    reg.fallos += 1;
    if (reg.fallos >= 3) {
      reg.fallos = 0;
      reg.hasta = ahora() + 5 * 60000;
      return { ok: false, error: 'locked', lockedUntil: new Date(reg.hasta).toISOString() };
    }
    return { ok: false, error: 'invalid', remaining: 3 - reg.fallos };
  }
  reg.fallos = 0;
  db.sesion = p.id;
  try { sessionStorage.setItem('amigos-demo-user', p.id); } catch { /* sin almacenamiento */ }
  return { ok: true };
}

export async function logout() {
  db.sesion = null;
  try { sessionStorage.removeItem('amigos-demo-user'); } catch { /* sin almacenamiento */ }
}

export async function getSession() {
  if (!db.sesion) {
    try { db.sesion = sessionStorage.getItem('amigos-demo-user'); } catch { /* sin almacenamiento */ }
  }
  return sesionActual() ? { user: { id: db.sesion } } : null;
}

export async function loadAll() {
  await esperar(60);
  return { settings: copia(db.settings), profiles: copia(db.profiles), wishes: copia(db.wishes), offsetMs: 0 };
}

export async function loadWishes() {
  return copia(db.wishes);
}

// ---- Deseos ----
const sinPermiso = { error: { code: '42501', message: 'row-level security' } };
const puedeEditar = (userId) => esAdmin() || (sesionActual()?.id === userId && !bloqueado());

export async function saveWish({ id, user_id, position, title, url, notes }) {
  await esperar(60);
  if (id) {
    const w = db.wishes.find((x) => x.id === id);
    if (!w || !puedeEditar(w.user_id)) return sinPermiso;
    Object.assign(w, { title: title.trim(), url: url || null, notes: notes || null, updated_at: new Date().toISOString() });
    return { error: null };
  }
  if (!puedeEditar(user_id)) return sinPermiso;
  if (db.wishes.some((w) => w.user_id === user_id && w.position === position)) {
    return { error: { code: '23505', message: 'duplicate' } };
  }
  db.wishes.push({ id: `demo-w${nextId++}`, user_id, position, title: title.trim(), url: url || null, notes: notes || null, updated_at: new Date().toISOString() });
  return { error: null };
}

export async function deleteWish(id) {
  const w = db.wishes.find((x) => x.id === id);
  if (!w || !puedeEditar(w.user_id)) return sinPermiso;
  db.wishes = db.wishes.filter((x) => x.id !== id);
  return { error: null };
}

export async function moveWish(id, position) {
  const w = db.wishes.find((x) => x.id === id);
  if (!w || !puedeEditar(w.user_id)) return sinPermiso;
  if (db.wishes.some((x) => x.user_id === w.user_id && x.position === position)) {
    return { error: { code: '23505', message: 'duplicate' } };
  }
  w.position = position;
  return { error: null };
}

export async function swapWishes(a, b) {
  const wa = db.wishes.find((x) => x.id === a);
  const wb = db.wishes.find((x) => x.id === b);
  if (!wa || !wb || wa.user_id !== wb.user_id || !puedeEditar(wa.user_id)) return sinPermiso;
  [wa.position, wb.position] = [wb.position, wa.position];
  return { error: null };
}

// ---- Cuenta y apariencia ----
export async function changePassword(current, next) {
  await esperar();
  const me = sesionActual();
  if (!me) return { ok: false, error: 'auth' };
  if (!next || next.length < 8 || next.length > 72) return { ok: false, error: 'weak' };
  if (next === current) return { ok: false, error: 'same' };
  me.must_change_password = false;           // la clave nueva NO se guarda: es una demostración
  return { ok: true };
}

export async function setAppearance({ userId = null, tema = null, color = null, avatarPath = null, clearAvatar = false }) {
  await esperar(60);
  const me = sesionActual();
  if (!me) return { ok: false, error: 'auth' };
  const objetivo = db.profiles.find((p) => p.id === (userId || me.id));
  if (!objetivo) return { ok: false, error: 'not_found' };
  if (objetivo.id !== me.id && !me.is_admin) return { ok: false, error: 'forbidden' };
  if (tema) objetivo.tema = tema;
  if (color) objetivo.avatar_color = color.toLowerCase();
  if (avatarPath) objetivo.avatar_path = avatarPath;
  else if (clearAvatar) objetivo.avatar_path = null;
  if (objetivo.id === me.id) objetivo.setup_done = true;
  return { ok: true };
}

// En la demo la "foto subida" se guarda como data URL dentro de la ruta.
export async function uploadAvatar(userId, blob) {
  const url = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
  return { ok: true, path: url };
}

export async function borrarAvatar() { /* nada que borrar en memoria */ }

let fotoDemo = null;
/** Foto de ejemplo dibujada con canvas (no hay imágenes externas). */
function crearFotoDemo() {
  if (fotoDemo) return fotoDemo;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#2b1b6b');
  grad.addColorStop(1, '#8e4ec6');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffe9a8';
  g.beginPath(); g.arc(88, 44, 18, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#0d0a2a';
  g.beginPath(); g.arc(0, 128, 90, 0, Math.PI * 2); g.fill();
  fotoDemo = c.toDataURL('image/png');
  return fotoDemo;
}

export function avatarUrl(path) {
  if (!path) return null;
  if (path === 'data:foto-demo') return crearFotoDemo();
  return path.startsWith('data:image/') ? path : null;
}

// ---- Sorteo ----
function sortearSiCorresponde() {
  if (db.settings.drawn_at) return true;
  const ids = db.profiles.filter((p) => p.is_participant).map((p) => p.id);
  if (ids.length < 2) return false;
  db.assignments = generarDesarreglo(ids).map((a) => ({ ...a, revealed: false }));
  db.settings.drawn_at = new Date().toISOString();
  return true;
}

export async function miAmigoSecreto() {
  await esperar(200);
  const me = sesionActual();
  if (!me) return { ok: false, error: 'auth' };
  if (ahora() < new Date(db.settings.draw_at).getTime()) return { ok: false, error: 'too_early' };
  if (!me.is_participant) return { ok: false, error: 'not_participant' };
  if (!sortearSiCorresponde()) return { ok: false, error: 'few_participants' };
  const a = db.assignments.find((x) => x.giver === me.id);
  if (!a) return { ok: false, error: 'no_assignment' };
  a.revealed = true;
  const r = db.profiles.find((p) => p.id === a.receiver);
  return {
    ok: true,
    receiver: { id: r.id, display_name: r.display_name, avatar_color: r.avatar_color, avatar_path: r.avatar_path, tema: r.tema },
  };
}

// ---- Administración ----
const soloAdmin = () => (esAdmin() ? null : { ok: false, error: 'forbidden' });

export async function adminResetPassword(userId, next) {
  const f = soloAdmin(); if (f) return f;
  if (!next || next.length < 8 || next.length > 72) return { ok: false, error: 'weak' };
  const p = db.profiles.find((x) => x.id === userId);
  if (!p) return { ok: false, error: 'not_found' };
  p.must_change_password = true;
  delete db.intentos[p.username];
  return { ok: true };
}

export async function adminUnlock(userId) {
  const f = soloAdmin(); if (f) return f;
  const p = db.profiles.find((x) => x.id === userId);
  if (!p) return { ok: false, error: 'not_found' };
  delete db.intentos[p.username];
  return { ok: true };
}

export async function adminSetParticipant(userId, value) {
  const f = soloAdmin(); if (f) return f;
  if (db.settings.drawn_at) return { ok: false, error: 'drawn' };
  const p = db.profiles.find((x) => x.id === userId);
  if (!p) return { ok: false, error: 'not_found' };
  p.is_participant = !!value;
  return { ok: true };
}

export async function adminSetSettings({ drawAt, eventAt, editLockAt, minAmount }) {
  const f = soloAdmin(); if (f) return f;
  if (!drawAt || !eventAt || !editLockAt || !(minAmount >= 0)) return { ok: false, error: 'invalid' };
  if (db.settings.drawn_at && new Date(drawAt).getTime() !== new Date(db.settings.draw_at).getTime()) {
    return { ok: false, error: 'drawn' };
  }
  Object.assign(db.settings, { draw_at: drawAt, event_at: eventAt, edit_lock_at: editLockAt, min_amount: minAmount });
  return { ok: true };
}

export async function adminRehacerSorteo() {
  const f = soloAdmin(); if (f) return f;
  if (db.assignments.some((a) => a.revealed)) return { ok: false, error: 'revealed' };
  db.assignments = [];
  db.settings.drawn_at = null;
  let redrawn = false;
  if (ahora() >= new Date(db.settings.draw_at).getTime()) redrawn = sortearSiCorresponde();
  return { ok: true, redrawn };
}

export async function adminEstadoReveladas() {
  const f = soloAdmin(); if (f) return f;
  const estado = {};
  for (const p of db.profiles.filter((x) => x.is_participant)) {
    estado[p.id] = db.assignments.some((a) => a.giver === p.id && a.revealed);
  }
  return { ok: true, drawn: !!db.settings.drawn_at, estado };
}
