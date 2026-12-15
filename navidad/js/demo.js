// Modo demostración (?demo=1): reemplaza a api.js con datos INVENTADOS en memoria.
// No usa Supabase ni red: ninguna petición. La clave de todos es "demo". Nombres y deseos son ficticios.
// Expone las mismas funciones que api.js. Solo se carga con ?demo=1 (app.js lo importa de forma dinámica).
// Estados que se pueden ver:
//   - listas abiertas (por defecto) o cerradas: ?demo=1&estado=cerrada
//   - una persona sin deseos (Gaia) y otras con 1, 2 o 3
//   - cambio de clave obligatorio: entra como Iris
//   - bloqueo del login: 5 intentos fallidos con la misma persona (dura 30 s)
import { registrarMotivos } from './motivos.js';

const CLAVE = 'demo';
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 30000;
const CERRADA = new URLSearchParams(location.search).get('estado') === 'cerrada';
const DIA = 86400000;
const esperar = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const copia = (x) => JSON.parse(JSON.stringify(x));

// username, nombre, emoji, motivo
const GENTE = [
  ['alba_demo', 'Alba', '🎅', 'estrella'],
  ['bruno_demo', 'Bruno', '🦌', 'adviento'],
  ['carla_demo', 'Carla', '🕊️', 'paloma'],
  ['diego_demo', 'Diego', '⛄', 'tren'],
  ['elena_demo', 'Elena', '❄️', 'bola-de-nieve'],
  ['fabian_demo', 'Fabián', '⭐', 'reno'],
  ['gaia_demo', 'Gaia', '🔔', 'trineo'],
  ['constanza_demo', 'Constanza Valentina Ibarra-Sol', '🎄', 'arbol'],   // 30 caracteres
  ['iris_demo', 'Iris', '🧸', 'jengibre'],
];
registrarMotivos(Object.fromEntries(GENTE.map(([u, , , m]) => [u, m])));

export const demoInfo = {
  clave: CLAVE,
  usuarios: [
    { username: 'admin_demo', etiqueta: 'Admin' },
    ...GENTE.map(([username, nombre]) => ({ username, etiqueta: nombre.length > 12 ? 'Constanza (nombre largo)' : nombre })),
  ],
};

const perfil = (username, display_name, icon, extra = {}) => ({
  id: `demo-${username}`, username, display_name, icon,
  is_admin: false, is_participant: true, must_change_password: false, ...extra,
});

const db = {
  profiles: [
    perfil('admin_demo', 'Administrador', '🔔', { is_admin: true, is_participant: false }),
    ...GENTE.map(([u, n, i]) => perfil(u, n, i, u === 'iris_demo' ? { must_change_password: true } : {})),
  ],
  wishes: [],
  settings: {
    event_at: new Date(Date.now() + 9 * DIA + 3 * 3600000).toISOString(),
    edit_lock_at: new Date(Date.now() + (CERRADA ? -DIA : 5 * DIA)).toISOString(),
    min_amount: 15000,
  },
  claves: {},        // username -> clave actual (por defecto "demo")
  intentos: {},      // username -> { fallos, hasta }
  userId: null,
};

let nextId = 1;
const deseo = (user, position, title, url, notes) => db.wishes.push({
  id: `w${nextId++}`, user_id: `demo-${user}`, position, title, url: url || null, notes: notes || null,
  updated_at: new Date().toISOString(),
});
deseo('alba_demo', 1, 'Libro de cocina italiana', 'https://www.ejemplo.com/libro-cocina', 'Tapa dura, en español');
deseo('alba_demo', 2, 'Set de té de hojas sueltas', null, 'Sabores suaves, sin canela');
deseo('alba_demo', 3, 'Bufanda de lana gris', null, null);
deseo('bruno_demo', 1, 'Audífonos inalámbricos', 'https://www.ejemplo.com/audifonos', 'Color negro');
deseo('bruno_demo', 2, 'Juego de mesa cooperativo', null, 'Para 4 personas');
deseo('bruno_demo', 3, 'Zapatillas de running', 'https://www.ejemplo.com/zapatillas', 'Talla 42');
deseo('carla_demo', 1, 'Planta de interior (helecho)', null, 'Maceta blanca');
deseo('carla_demo', 2, 'Cuaderno de bocetos A4', null, null);
deseo('diego_demo', 1, 'Trenes a escala: vagón de carga', 'https://www.ejemplo.com/vagon', 'Escala HO');
deseo('diego_demo', 2, 'Termo de acero 1 litro', null, null);
deseo('diego_demo', 3, 'Mochila impermeable', null, 'Más de 25 litros');
deseo('elena_demo', 1, 'Vela aromática de pino', null, null);
deseo('elena_demo', 2, 'Guantes térmicos para pantalla táctil', null, 'Talla M');
deseo('elena_demo', 3, 'Rompecabezas de 1000 piezas', 'https://www.ejemplo.com/rompecabezas', 'Paisaje invernal');
deseo('fabian_demo', 1, 'Parlante portátil', 'https://www.ejemplo.com/parlante', null);
deseo('constanza_demo', 1, 'Árbol de Navidad de mesa con luces cálidas', null, 'Que sea de unos 60 cm');
deseo('constanza_demo', 2, 'Calendario de pared de acuarelas', null, null);
deseo('constanza_demo', 3, 'Delantal de lino', null, 'Color arena');
deseo('iris_demo', 1, 'Galletas de jengibre para decorar (kit)', null, null);
deseo('iris_demo', 2, 'Taza grande de cerámica', null, null);
// gaia_demo queda sin deseos a propósito (estado "sin deseos")

const errRLS = () => ({ error: { code: '42501', message: 'row-level security' } });
const cerrada = () => Date.now() >= new Date(db.settings.edit_lock_at).getTime();
const actor = () => db.profiles.find((p) => p.id === db.userId) || null;
const puedeEditar = (ownerId) => { const a = actor(); return !!a && (a.is_admin || (a.id === ownerId && !cerrada())); };

// ---- Mismas funciones que api.js ---------------------------------------------------------------------------------
// Doble mínimo de supabase-js: app.js solo usa sb.auth.onAuthStateChange. No hay cliente ni red.
export const sb = { auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } };

export async function login(username, password) {
  await esperar();
  const p = db.profiles.find((x) => x.username === username);
  const est = (db.intentos[username] ||= { fallos: 0, hasta: 0 });
  if (est.hasta > Date.now()) return { ok: false, error: 'locked', lockedUntil: new Date(est.hasta).toISOString() };
  if (!p || password !== (db.claves[username] ?? CLAVE)) {
    est.fallos += 1;
    if (est.fallos >= MAX_INTENTOS) {
      est.fallos = 0;
      est.hasta = Date.now() + BLOQUEO_MS;
      return { ok: false, error: 'locked', lockedUntil: new Date(est.hasta).toISOString() };
    }
    return { ok: false, error: 'invalid', remaining: MAX_INTENTOS - est.fallos };
  }
  est.fallos = 0;
  db.userId = p.id;
  try { sessionStorage.setItem('buzon-demo-sesion', p.id); } catch { /* sin almacenamiento */ }
  return { ok: true };
}

export async function logout() {
  db.userId = null;
  try { sessionStorage.removeItem('buzon-demo-sesion'); } catch { /* sin almacenamiento */ }
}

export async function getSession() {
  if (!db.userId) {
    let id = null;
    try { id = sessionStorage.getItem('buzon-demo-sesion'); } catch { /* sin almacenamiento */ }
    if (id && db.profiles.some((p) => p.id === id)) db.userId = id;
  }
  return db.userId ? { user: { id: db.userId } } : null;
}

export async function loadAll() {
  await esperar(80);
  return { settings: copia(db.settings), profiles: copia(db.profiles), wishes: copia(db.wishes).sort((a, b) => a.position - b.position) };
}

export async function loadWishes() {
  return copia(db.wishes).sort((a, b) => a.position - b.position);
}

export async function saveWish({ id, user_id, position, title, url, notes }) {
  await esperar();
  if (!puedeEditar(id ? db.wishes.find((w) => w.id === id)?.user_id : user_id)) return errRLS();
  if (!title || title.length > 80 || (notes && notes.length > 200)) return { error: { code: '23514' } };
  if (id) {
    const w = db.wishes.find((x) => x.id === id);
    if (!w) return { error: { code: 'PGRST116' } };
    Object.assign(w, { title, url, notes, updated_at: new Date().toISOString() });
    return { error: null };
  }
  if (db.wishes.some((w) => w.user_id === user_id && w.position === position)) return { error: { code: '23505' } };
  deseo(user_id.replace('demo-', ''), position, title, url, notes);
  return { error: null };
}

export async function deleteWish(id) {
  await esperar();
  const w = db.wishes.find((x) => x.id === id);
  if (!w || !puedeEditar(w.user_id)) return errRLS();
  db.wishes = db.wishes.filter((x) => x.id !== id);
  return { error: null };
}

export async function moveWishTo(id, position) {
  await esperar();
  const w = db.wishes.find((x) => x.id === id);
  if (!w || !puedeEditar(w.user_id)) return errRLS();
  w.position = position;
  return { error: null };
}

export async function swapWishes(a, b) {
  await esperar();
  const wa = db.wishes.find((x) => x.id === a);
  const wb = db.wishes.find((x) => x.id === b);
  if (!wa || !wb || !puedeEditar(wa.user_id)) return errRLS();
  [wa.position, wb.position] = [wb.position, wa.position];
  return { error: null };
}

export async function changePassword(current, next) {
  await esperar();
  const a = actor();
  if (!a) return { ok: false, error: 'server' };
  const est = (db.intentos[a.username] ||= { fallos: 0, hasta: 0 });
  if (est.hasta > Date.now()) return { ok: false, error: 'locked' };
  if (current !== (db.claves[a.username] ?? CLAVE)) {
    est.fallos += 1;
    if (est.fallos >= MAX_INTENTOS) { est.fallos = 0; est.hasta = Date.now() + BLOQUEO_MS; return { ok: false, error: 'locked' }; }
    return { ok: false, error: 'invalid', remaining: MAX_INTENTOS - est.fallos };
  }
  if (next.length < 8 || next.length > 72) return { ok: false, error: 'weak' };
  if (next === current) return { ok: false, error: 'same' };
  db.claves[a.username] = next;
  a.must_change_password = false;
  return { ok: true };
}

export async function adminResetPassword(userId, next) {
  await esperar();
  const a = actor();
  const p = db.profiles.find((x) => x.id === userId);
  if (!a?.is_admin || !p) return { ok: false, error: 'server' };
  db.claves[p.username] = next;
  p.must_change_password = true;
  return { ok: true };
}

export async function adminUnlock(userId) {
  await esperar();
  const p = db.profiles.find((x) => x.id === userId);
  if (!actor()?.is_admin || !p) return { ok: false, error: 'server' };
  db.intentos[p.username] = { fallos: 0, hasta: 0 };
  return { ok: true };
}

export async function setIcon(icon) {
  await esperar();
  const a = actor();
  if (!a) return { ok: false, error: 'server' };
  a.icon = icon;
  return { ok: true };
}
