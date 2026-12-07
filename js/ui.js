// Utilidades de interfaz. Todo el contenido de usuario se inserta como texto (nunca innerHTML).
import { TIME_ZONE } from './config.js';

/** Crea elementos de forma segura. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (key === 'href') el.setAttribute('href', safeHref(value));
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
}

/** Solo permite rutas internas (#...) o https. */
export function safeHref(value) {
  const s = String(value || '');
  if (s.startsWith('#')) return s;
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.href;
  } catch { /* inválida */ }
  return '#';
}

/** Normaliza el link que escribe el usuario. Lanza Error con mensaje amigable. */
export function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
  let u;
  try {
    u = new URL(s);
  } catch {
    throw new Error('El link no parece válido.');
  }
  if (u.protocol === 'http:') u.protocol = 'https:';
  if (u.protocol !== 'https:') throw new Error('Solo se permiten links web (https://).');
  if (!u.hostname.includes('.') || u.username || u.password) throw new Error('El link no parece válido.');
  const out = u.href.replace(/'/g, '%27');
  if (/[\s<>"]/.test(out)) throw new Error('El link no parece válido.');
  if (out.length > 500) throw new Error('El link es muy largo (máx. 500 caracteres).');
  return out;
}

export function domainOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export const fmtCLP = (n) =>
  new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(n);

export function fmtDate(date, opts = {}) {
  return new Intl.DateTimeFormat('es-CL', { timeZone: TIME_ZONE, ...opts }).format(date);
}

export function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function mmss(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/** Cookie simple de consentimiento. */
export const cookie = {
  get(name) {
    const match = document.cookie.split('; ').find((c) => c.startsWith(name + '='));
    return match ? decodeURIComponent(match.split('=')[1]) : null;
  },
  set(name, value, days = 365) {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${days * 86400}; Path=/; SameSite=Strict${secure}`;
  },
};

/** Preferencias livianas del navegador (pueden fallar en modo privado). */
export const prefs = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* sin almacenamiento */ }
  },
};

export function toast(message, type = 'ok') {
  const box = document.getElementById('toasts');
  const item = h('div', { class: `toast toast-${type}` }, message);
  box.append(item);
  setTimeout(() => item.classList.add('out'), 3200);
  setTimeout(() => item.remove(), 3700);
}

/** Traduce errores de Supabase a mensajes claros. */
export function errorText(error) {
  if (!error) return 'Ocurrió un error. Intenta nuevamente.';
  const code = error.code || '';
  const msg = String(error.message || '');
  if (code === '42501' || msg.includes('row-level security')) {
    return 'No tienes permiso para editar esta lista o la edición ya está cerrada.';
  }
  if (code === '23514') return 'Algún dato no es válido. Revisa el título, el link o las notas.';
  if (code === '23505') return 'Ese espacio ya está ocupado. Recarga la página.';
  if (code === 'PGRST301' || msg.includes('JWT')) return 'Tu sesión expiró. Vuelve a ingresar.';
  if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) return 'Sin conexión. Revisa tu internet.';
  return 'Ocurrió un error. Intenta nuevamente.';
}
