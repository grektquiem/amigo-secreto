// Loh' the rial · aplicación (SPA con rutas por hash). Todo el contenido de usuario se inserta como texto.
// Con ?demo=1 usa demo.js (datos en memoria) en vez de api.js (Supabase).
import {
  h, clear, fmtDate, fmtCLP, normalizeUrl, domainOf, toast, errorText,
} from '../../js/ui.js';
import {
  TEMAS, TEMA_DEFECTO, temaValido, aplicarTema,
  PALETA, COLOR_DEFECTO, colorValido, tintaSobre, inicial, colorEfectivo, usaCartaIlustrada, urlCarta,
} from './temas.js';
import { correrCarrusel } from './carrusel.js';
import { crearCarta, activarEfecto, crearDorso, crearCartaVolteable, precargarCartas } from './carta.js';
import { lanzarConfeti } from './confeti.js';
import { svg, iconoLinea, crearBanner, crearFondoTema, precargarBanners } from './dibujos.js';
import * as sonido from './sonido.js';

const DEMO = new URLSearchParams(location.search).get('demo') === '1';
const api = await import(DEMO ? './demo.js' : './api.js');

const MAX_FOTO_BYTES = 2 * 1024 * 1024;
const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];

const state = {
  session: null, me: null, settings: null, profiles: [], wishes: [],
  offsetMs: 0, loaded: false, timers: [], cleanups: [], token: 0, reveladas: new Set(),
};

const root = document.getElementById('app');
const topbar = document.getElementById('topbar');

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const ahora = () => Date.now() + state.offsetMs;
const dateOf = (iso) => new Date(iso).getTime();
const isLocked = () => !!state.settings && ahora() >= dateOf(state.settings.edit_lock_at);
const sorteoAbierto = () => !!state.settings && ahora() >= dateOf(state.settings.draw_at);
const perfilDe = (id) => state.profiles.find((p) => p.id === id);
const esYo = (id) => state.me && state.me.id === id;
const fechaLarga = (iso) => fmtDate(new Date(iso), { dateStyle: 'full', timeStyle: 'short' });

const MENSAJES = {
  invalid: 'Usuario o contraseña incorrectos.',
  network: 'Sin conexión. Revisa tu internet.',
  server: 'Ocurrió un error. Intenta nuevamente.',
  forbidden: 'No tienes permiso para hacer esto.',
  auth: 'Tu sesión expiró. Vuelve a ingresar.',
  weak: 'La contraseña debe tener al menos 8 caracteres.',
  same: 'La contraseña nueva debe ser distinta de la actual.',
  drawn: 'El sorteo ya se hizo. Para cambiar esto, primero hay que rehacer el sorteo.',
  revealed: 'Alguien ya reveló su amigo secreto: no se puede rehacer el sorteo.',
  too_early: 'Todavía no es la hora del sorteo.',
  not_participant: 'No participas en el sorteo.',
  few_participants: 'Se necesitan al menos 2 participantes para sortear.',
  no_assignment: 'No tienes una asignación. Avisa al administrador.',
  not_found: 'No se encontró a esa persona.',
  upload: 'No se pudo subir la foto. Intenta con otra.',
};
const mensaje = (code) => MENSAJES[code] || MENSAJES.server;

function limpiar() {
  state.timers.forEach(clearInterval);
  state.timers = [];
  state.cleanups.forEach((fn) => { try { fn(); } catch { /* ya no existe */ } });
  state.cleanups = [];
}

function fijarVista(...nodos) {
  clear(root);
  if (DEMO) {
    root.append(h('p', { class: 'banner' },
      `Modo demostración: datos de ejemplo en memoria, sin Supabase. Clave de todos: ${api.demoInfo.clave}. `,
      'El sorteo se abre unos 20 segundos después de abrir la página.'));
  }
  root.append(...nodos.filter(Boolean));
  root.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Avatar: círculo con foto, o color + inicial. Nunca emojis.
// ---------------------------------------------------------------------------
function avatar(p, size = 'md', fuente) {
  const url = fuente !== undefined ? fuente : (p.avatar_path ? api.avatarUrl(p.avatar_path) : null);
  const color = colorEfectivo(p, !!url);                     // sin color propio: el acento de su temática
  const el = h('span', { class: `avatar av-${size}`, role: 'img', 'aria-label': `Avatar de ${p.display_name}` });
  el.style.setProperty('--av', color);                       // CSSOM: permitido por la CSP
  el.style.setProperty('--av-ink', tintaSobre(color));
  if (url) el.append(h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' }));
  else el.append(inicial(p.display_name));
  return el;
}

// ---------------------------------------------------------------------------
// Carta coleccionable de una persona (con efecto 3D que se limpia al re-renderizar)
// ---------------------------------------------------------------------------
// El RPC del sorteo no trae setup_done: se toma de la lista de perfiles.
const perfilCompleto = (p) => {
  const base = state.profiles.find((x) => x.id === p.id) || {};
  return { ...base, ...p, setup_done: base.setup_done ?? p.setup_done };
};

const contarDeseos = (id) => state.wishes.filter((w) => w.user_id === id).length;

function cartaDe(p, { interactiva = true, ...opciones } = {}) {
  const el = crearCarta(perfilCompleto(p), { fotoUrl: p.avatar_path ? api.avatarUrl(p.avatar_path) : null, ...opciones });
  if (interactiva) state.cleanups.push(activarEfecto(el));
  return el;
}

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// Tarjeta de bienvenida con humor: aparece la primera vez, se cierra y se recuerda en localStorage.
function bienvenida(id, titulo, texto) {
  const clave = `amigos-bienvenida-${id}`;
  try { if (localStorage.getItem(clave) === '1') return null; } catch { /* sin storage: se muestra */ }
  const tarjeta = h('section', { class: 'bienvenida', role: 'note', 'aria-label': titulo },
    h('h3', {}, titulo),
    h('p', {}, texto),
    h('button', {
      type: 'button', class: 'btn small',
      onclick: () => {
        try { localStorage.setItem(clave, '1'); } catch { /* no se pudo recordar */ }
        tarjeta.remove();
      },
    }, 'Entendido'));
  return tarjeta;
}

// Mensaje de Navidad de rodruu: solo del 25-12-2026 al 31-12-2026 (hora de Chile), se cierra y se recuerda.
const NAVIDAD_DESDE = Date.parse('2026-12-25T00:00:00-03:00');   // inclusive
const NAVIDAD_HASTA = Date.parse('2027-01-01T00:00:00-03:00');   // exclusive
const NAVIDAD_CLAVE = 'amigos-navidad-2026';

function mensajeNavidad() {
  const t = ahora();
  if (!(t >= NAVIDAD_DESDE && t < NAVIDAD_HASTA)) return null;
  try { if (localStorage.getItem(NAVIDAD_CLAVE) === '1') return null; } catch { /* sin storage: se muestra */ }
  const tarjeta = h('section', { class: 'navidad-mensaje', role: 'note', 'aria-label': 'Mensaje de Navidad' },
    h('h2', {}, '¡Feliz Navidad!'),
    h('span', { class: 'navidad-adorno', 'aria-hidden': 'true' }, h('span', { class: 'navidad-rombo' })),
    h('p', { class: 'navidad-texto' }, 'Feliz navidad chiquillos, los quiero caleta, espero que pasen una muy linda navidad con sus seres queridos'),
    h('p', { class: 'navidad-firma' }, '— rodruu'),
    h('button', {
      type: 'button', class: 'btn small',
      onclick: () => {
        try { localStorage.setItem(NAVIDAD_CLAVE, '1'); } catch { /* no se pudo recordar */ }
        tarjeta.remove();
      },
    }, 'Gracias'));
  return tarjeta;
}

// Portada de una persona: banner de su temática, su carta montada sobre el borde y sus datos.
function portadaPerfil(p, { titulo, propio = false, datos = [] }) {
  return h('div', { class: 'perfil-portada' },
    crearBanner(p.tema, titulo),
    h('div', { class: 'perfil-carta' }, cartaDe(p, { propio, deseos: contarDeseos(p.id), tam: 'md' })),
    h('div', { class: 'perfil-datos' }, datos));
}

// ---------------------------------------------------------------------------
// Foto: validar, recortar cuadrado, redimensionar (máx. 256x256) y comprimir
// ---------------------------------------------------------------------------
async function cargarBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(file); } catch { /* probar con <img> */ }
  }
  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('No se pudo leer la foto.'));
    fr.readAsDataURL(file);
  });
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('La imagen no es válida.'));
    img.src = dataUrl;
  });
}

const aBlob = (canvas, tipo, calidad) => new Promise((resolve) => canvas.toBlob(resolve, tipo, calidad));

async function procesarFoto(file) {
  if (!file) throw new Error('No se eligió ninguna foto.');
  if (!TIPOS_FOTO.includes(file.type)) throw new Error('Usa una foto JPG, PNG o WebP.');
  if (file.size > MAX_FOTO_BYTES) throw new Error('La foto pesa más de 2 MB.');

  const bmp = await cargarBitmap(file);
  const w = bmp.width || bmp.naturalWidth;
  const hh = bmp.height || bmp.naturalHeight;
  const lado = Math.min(w, hh);
  if (!lado) throw new Error('La imagen no es válida.');
  const salida = Math.min(256, lado);

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = salida;
  canvas.getContext('2d').drawImage(bmp, (w - lado) / 2, (hh - lado) / 2, lado, lado, 0, 0, salida, salida);

  let blob = await aBlob(canvas, 'image/webp', 0.85);
  if (!blob || blob.type !== 'image/webp') blob = await aBlob(canvas, 'image/jpeg', 0.88);
  if (!blob || blob.size > MAX_FOTO_BYTES) throw new Error('No se pudo comprimir la foto.');

  const dataUrl = await new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(new Error('No se pudo leer la foto.'));
    fr.readAsDataURL(blob);
  });
  return { blob, ext: blob.type === 'image/webp' ? 'webp' : 'jpg', dataUrl };
}

// ---------------------------------------------------------------------------
// Carga de datos
// ---------------------------------------------------------------------------
async function cargar() {
  const data = await api.loadAll();
  state.settings = data.settings;
  state.profiles = data.profiles;
  state.wishes = data.wishes;
  state.offsetMs = data.offsetMs || 0;
  state.me = perfilDe(state.session.user.id) || null;
  state.loaded = true;
}

async function refrescarDeseos() {
  state.wishes = await api.loadWishes();
}

function aplicarTemaUsuario() {
  const tema = state.me ? state.me.tema : TEMA_DEFECTO;
  aplicarTema(document.documentElement, tema);
}

async function cerrarSesion() {
  limpiar();
  await api.logout();
  Object.assign(state, { session: null, me: null, settings: null, profiles: [], wishes: [], loaded: false, offsetMs: 0 });
  aplicarTema(document.documentElement, TEMA_DEFECTO);
  location.hash = '#/';
  await render();
}

// ---------------------------------------------------------------------------
// Cuenta atrás hasta `hastaMs` (hora del servidor). Llama a onFin al llegar a cero.
// ---------------------------------------------------------------------------
function contador(hastaMs, onFin, { grande = false } = {}) {
  const unidades = [['dias', 'días'], ['horas', 'horas'], ['min', 'min'], ['seg', 'seg']].map(([k, etiqueta]) => {
    const valor = h('strong', {}, '00');
    return { k, valor, el: h('div', { class: 'unit' }, valor, h('span', {}, etiqueta)) };
  });
  const partes = [];
  unidades.forEach((u, i) => {
    if (i) partes.push(h('span', { class: 'sep', 'aria-hidden': 'true' }, ':'));
    partes.push(u.el);
  });
  const caja = h('div', { class: grande ? 'countdown grande' : 'countdown', role: 'timer', 'aria-label': 'Cuenta regresiva hasta el sorteo' }, partes);
  const pad = (n) => String(n).padStart(2, '0');

  const tick = () => {
    const ms = hastaMs - ahora();
    if (ms <= 0) { onFin(); return false; }
    const t = Math.floor(ms / 1000);
    const v = [Math.floor(t / 86400), Math.floor((t % 86400) / 3600), Math.floor((t % 3600) / 60), t % 60];
    unidades.forEach((u, i) => {
      const nuevo = pad(v[i]);
      if (u.valor.textContent === nuevo) return;
      u.valor.textContent = nuevo;
      if (u.k === 'seg') {                                    // animación sutil al cambiar los segundos
        u.valor.classList.remove('tic');
        void u.valor.offsetWidth;
        u.valor.classList.add('tic');
      }
    });
    return true;
  };
  if (tick()) {
    const id = setInterval(() => { if (!tick()) clearInterval(id); }, 1000);
    state.timers.push(id);
  }
  return caja;
}

// ---------------------------------------------------------------------------
// Editor de apariencia (temática + avatar). Sirve para uno mismo y para el admin.
// ---------------------------------------------------------------------------
function editorApariencia(target, { textoBoton = 'Guardar', onSaved, permitirTema = true }) {
  const propio = esYo(target.id);
  const draft = {
    tema: temaValido(target.tema) ? target.tema : TEMA_DEFECTO,
    color: colorValido(target.avatar_color) ? target.avatar_color : COLOR_DEFECTO,
    modo: target.avatar_path ? 'foto' : 'color',
    blob: null, ext: null,
    previewUrl: target.avatar_path ? api.avatarUrl(target.avatar_path) : null,
  };

  const temaEnviar = () => (permitirTema ? draft.tema : null);   // sin permiso: la temática no se toca
  const prev = h('div', { class: 'vista-previa-carta' });
  const pintarPrev = () => {                                  // la carta propia, actualizándose en vivo
    clear(prev);
    prev.append(crearCarta(
      { display_name: target.display_name, avatar_color: draft.color, tema: draft.tema },
      { fotoUrl: draft.modo === 'foto' ? draft.previewUrl : null, propio, tam: 'md' }));
  };

  // Temáticas: cada opción se ve con su propio estilo
  const notaIlus = h('p', { class: 'nota-ilustracion' },
    'Tu temática tiene carta ilustrada: la ilustración se ve siempre, a menos que subas una foto. ',
    'El color solo se usa en las temáticas que no tienen ilustración.');
  const temaBtns = TEMAS.map((t) => {
    return h('button', {
      type: 'button', class: 'tema-opt', role: 'radio', 'data-tema': t.id,
      'aria-checked': String(t.id === draft.tema),
      onclick: () => {
        draft.tema = t.id;
        temaBtns.forEach((b) => b.setAttribute('aria-checked', String(b === btnDe(t.id))));
        sincronizarModo();
        pintarPrev();
      },
    }, h('strong', {}, t.nombre), h('span', {}, t.descripcion));
  });
  const btnDe = (id) => temaBtns.find((b) => b.getAttribute('data-tema') === id);
  const temaGrid = h('div', { class: 'tema-grid', role: 'radiogroup', 'aria-label': 'Temática' }, temaBtns);

  // Color
  const inputColor = h('input', { type: 'color', value: draft.color, 'aria-label': 'Elegir otro color' });
  const swatches = PALETA.map((c) => {
    const b = h('button', {
      type: 'button', class: 'swatch', 'aria-label': `Color ${c}`, 'aria-pressed': String(c === draft.color),
      onclick: () => { setColor(c); },
    });
    b.style.setProperty('--sw', c);
    return b;
  });
  function setColor(c) {
    draft.color = c.toLowerCase();
    draft.modo = 'color';
    inputColor.value = draft.color;
    swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(PALETA[i].toLowerCase() === draft.color)));
    sincronizarModo();
    pintarPrev();
  }
  inputColor.addEventListener('input', () => setColor(inputColor.value));
  const boxColor = h('div', { class: 'swatches' }, swatches, inputColor);

  // Foto
  const msg = h('p', { class: 'error', role: 'alert' });
  const inputFoto = h('input', { type: 'file', accept: TIPOS_FOTO.join(','), 'aria-label': 'Elegir una foto' });
  inputFoto.addEventListener('change', async () => {
    msg.textContent = '';
    const file = inputFoto.files && inputFoto.files[0];
    if (!file) return;
    try {
      const r = await procesarFoto(file);
      Object.assign(draft, { blob: r.blob, ext: r.ext, previewUrl: r.dataUrl, modo: 'foto' });
      sincronizarModo();
      pintarPrev();
    } catch (e) {
      msg.textContent = e.message;
      inputFoto.value = '';
    }
  });
  const boxFoto = h('div', { class: 'stack' }, inputFoto,
    h('p', { class: 'hint' }, 'JPG, PNG o WebP, hasta 2 MB. Se recorta en cuadrado y se achica a 256 px.'));

  const btnColor = h('button', { type: 'button', onclick: () => { draft.modo = 'color'; sincronizarModo(); pintarPrev(); } }, 'Color');
  const hayIlustracion = () => usaCartaIlustrada({ tema: draft.tema });
  const btnFoto = h('button', { type: 'button', onclick: () => { draft.modo = 'foto'; sincronizarModo(); pintarPrev(); } }, 'Foto');
  function sincronizarModo() {
    btnColor.setAttribute('aria-pressed', String(draft.modo === 'color'));
    btnFoto.setAttribute('aria-pressed', String(draft.modo === 'foto'));
    boxFoto.hidden = draft.modo !== 'foto';
    const ilus = hayIlustracion();                            // con ilustración, el color no cambia la carta
    btnColor.textContent = ilus ? 'Ilustración' : 'Color';
    notaIlus.hidden = !(ilus && draft.modo === 'color');
    boxColor.classList.toggle('sin-efecto', ilus);
  }

  const guardar = h('button', { type: 'button', class: 'btn' }, textoBoton);
  guardar.addEventListener('click', async () => {
    msg.textContent = '';
    const userId = propio ? null : target.id;
    const anterior = target.avatar_path;
    guardar.disabled = true;
    try {
      let res;
      if (draft.modo === 'foto') {
        if (draft.blob) {
          const up = await api.uploadAvatar(target.id, draft.blob, draft.ext);
          if (!up.ok) { msg.textContent = mensaje('upload'); return; }
          res = await api.setAppearance({ userId, tema: temaEnviar(), color: draft.color, avatarPath: up.path });
          if (!res.ok) await api.borrarAvatar(up.path);
          else if (anterior && anterior !== up.path) await api.borrarAvatar(anterior);
        } else if (anterior) {
          res = await api.setAppearance({ userId, tema: temaEnviar(), color: draft.color });
        } else {
          msg.textContent = 'Elige una foto o cambia a color.';
          return;
        }
      } else {
        res = await api.setAppearance({ userId, tema: temaEnviar(), color: draft.color, clearAvatar: true });
        if (res.ok && anterior) await api.borrarAvatar(anterior);
      }
      if (!res.ok) { msg.textContent = mensaje(res.error); return; }
      toast('Apariencia guardada');
      await onSaved();
    } catch (e) {
      msg.textContent = errorText(e);
    } finally {
      guardar.disabled = false;
    }
  });

  sincronizarModo();
  pintarPrev();
  return h('div', { class: 'stack' },
    prev,
    permitirTema ? h('div', {}, h('label', {}, 'Temática'), temaGrid)
      : null,
    h('div', {},
      h('label', {}, 'Avatar'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Tipo de avatar' }, btnColor, btnFoto)),
    boxColor, notaIlus, boxFoto, msg, guardar);
}

// ---------------------------------------------------------------------------
// Formulario de cambio de contraseña
// ---------------------------------------------------------------------------
function formClave({ forzado, onDone }) {
  const actual = h('input', { type: 'password', id: 'pw-actual', autocomplete: 'current-password', required: true, maxlength: 72 });
  const nueva = h('input', { type: 'password', id: 'pw-nueva', autocomplete: 'new-password', required: true, minlength: 8, maxlength: 72 });
  const repetir = h('input', { type: 'password', id: 'pw-repetir', autocomplete: 'new-password', required: true, minlength: 8, maxlength: 72 });
  const msg = h('p', { class: 'error', role: 'alert' });
  const boton = h('button', { type: 'submit', class: 'btn btn-block' }, 'Cambiar contraseña');

  const form = h('form', {
    class: 'stack',
    onsubmit: async (ev) => {
      ev.preventDefault();
      msg.textContent = '';
      if (nueva.value !== repetir.value) { msg.textContent = 'Las contraseñas nuevas no coinciden.'; return; }
      boton.disabled = true;
      const r = await api.changePassword(actual.value, nueva.value);
      boton.disabled = false;
      if (!r.ok) {
        msg.textContent = r.error === 'invalid'
          ? `La contraseña actual no es correcta.${r.remaining != null ? ` Intentos restantes: ${r.remaining}.` : ''}`
          : r.error === 'locked' ? 'Demasiados intentos. Espera unos minutos.' : mensaje(r.error);
        return;
      }
      toast('Contraseña actualizada');
      form.reset();
      await onDone();
    },
  },
  h('div', {}, h('label', { for: 'pw-actual' }, forzado ? 'Contraseña temporal (la que te dieron)' : 'Contraseña actual'), actual),
  h('div', {}, h('label', { for: 'pw-nueva' }, 'Contraseña nueva (mínimo 8 caracteres)'), nueva),
  h('div', {}, h('label', { for: 'pw-repetir' }, 'Repite la contraseña nueva'), repetir),
  msg, boton);
  return form;
}

// ---------------------------------------------------------------------------
// Vistas: login y primer ingreso
// ---------------------------------------------------------------------------
function viewLogin() {
  const volverPortada = h('a', { class: 'volver-portada' }, '← Volver a druu');
  volverPortada.setAttribute('href', '../');   // h() solo deja pasar https:// en href; este enlace es interno
  const usuario = h('input', { type: 'text', id: 'usuario', autocomplete: 'username', required: true, maxlength: 30, autocapitalize: 'none', spellcheck: 'false' });
  const clave = h('input', { type: 'password', id: 'clave', autocomplete: 'current-password', required: true, maxlength: 72 });
  const msg = h('p', { class: 'error', role: 'alert' });
  const boton = h('button', { type: 'submit', class: 'btn btn-block big' }, 'Entrar');

  const entrar = async () => {
    msg.textContent = '';
    boton.disabled = true;
    const r = await api.login(usuario.value.trim().toLowerCase(), clave.value);
    boton.disabled = false;
    if (!r.ok) {
      if (r.error === 'locked') {
        const hora = r.lockedUntil ? fmtDate(new Date(r.lockedUntil), { timeStyle: 'short' }) : 'unos minutos';
        msg.textContent = `Demasiados intentos. Intenta de nuevo a las ${hora}.`;
      } else if (r.error === 'invalid') {
        msg.textContent = r.remaining != null
          ? `Usuario o contraseña incorrectos. Intentos restantes: ${r.remaining}.` : mensaje('invalid');
      } else {
        msg.textContent = mensaje(r.error);
      }
      return;
    }
    clave.value = '';
    state.session = await api.getSession();
    state.loaded = false;
    location.hash = '#/';
    await render();
  };

  const form = h('form', { class: 'stack', onsubmit: (ev) => { ev.preventDefault(); entrar(); } },
    h('div', {}, h('label', { for: 'usuario' }, 'Usuario'), usuario),
    h('div', {}, h('label', { for: 'clave' }, 'Contraseña'), clave),
    msg, boton);

  const demo = DEMO && h('div', { class: 'stack' },
    h('p', { class: 'small muted' }, 'Entrar rápido como:'),
    h('div', { class: 'row' }, api.demoInfo.usuarios.map((u) =>
      h('button', {
        type: 'button', class: 'btn btn-ghost small',
        onclick: () => { usuario.value = u; clave.value = api.demoInfo.clave; entrar(); },
      }, u))));

  const abanico = h('div', { class: 'abanico', 'aria-hidden': 'true' },
    [-24, -12, 0, 12, 24].map((grados, i) => {
      const dorso = crearDorso({ tam: 'sm' });
      dorso.style.setProperty('--r', `${grados}deg`);
      dorso.style.setProperty('--d', `${i * 0.35}s`);
      dorso.style.zIndex = String(i < 3 ? i : 4 - i);
      return dorso;
    }));

  const marca = svg('<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5 19 12l-7 8.5L5 12z"/></svg>');
  fijarVista(h('div', { class: 'login' },
    h('div', { class: 'login-cabecera' },
      h('h1', { class: 'logo-serif' }, 'Loh\' the rial'),
      h('div', { class: 'logo-linea', 'aria-hidden': 'true' }, marca),
      h('p', { class: 'lema' }, 'Tu amigo secreto te espera')),
    h('section', { class: 'panel stack' },
      h('h2', {}, 'Entrar'),
      h('p', { class: 'chiste' }, 'Ingresa con tu usuario y tu contraseña.'),
      form, demo),
    volverPortada,
    abanico));
  usuario.focus({ preventScroll: true });
}

function viewSetup(paso) {
  topbar.hidden = true;
  document.body.classList.remove('has-nav');
  if (paso === 1) {
    fijarVista(h('section', { class: 'panel narrow stack' },
      h('h1', {}, `Hola, ${state.me.display_name}`),
      h('p', {}, 'Primer ingreso, paso 1 de 2: elige tu propia contraseña.'),
      formClave({
        forzado: true,
        onDone: async () => { state.me.must_change_password = false; await render(); },
      })));
    return;
  }
  fijarVista(h('section', { class: 'panel stack' },
    h('h1', {}, 'Elige tu avatar'),
    h('p', {}, 'Primer ingreso, paso 2 de 2: elige tu avatar, un color o una foto. Podrás cambiar el avatar cuando quieras en Cuenta.'),
    editorApariencia(state.me, {
      textoBoton: 'Guardar y entrar',
      permitirTema: false,
      onSaved: async () => { await cargar(); aplicarTemaUsuario(); location.hash = '#/'; await render(); },
    })));
}

// ---------------------------------------------------------------------------
// «¿Quién parte?»: sortea quién inicia la entrega. Su botón aparece desde las 00:00 (Chile) del día del intercambio.
// ---------------------------------------------------------------------------
const diaChile = (ms) => {                                    // 'AAAA-MM-DD' en America/Santiago
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(ms);
  const v = (tipo) => partes.find((x) => x.type === tipo).value;
  return `${v('year')}-${v('month')}-${v('day')}`;
};

function entradaQuienParte() {
  const evento = dateOf(state.settings.event_at);
  if (!Number.isFinite(evento) || diaChile(ahora()) < diaChile(evento)) return null;
  return h('div', { class: 'qp-entrada' },
    h('button', { type: 'button', class: 'btn big', onclick: () => { location.hash = '#/quien-parte'; } }, '¿Quién parte?'));
}

// El módulo se carga solo al entrar: si falla, el resto de la app no se entera.
async function viewQuienParte() {
  const token = state.token;
  const vivo = () => token === state.token;
  fijarVista(h('p', { class: 'loading' }, 'Cargando…'));
  try {
    const { montarQuienParte } = await import('./quien-parte.js');
    if (!vivo()) return;
    montarQuienParte({
      participantes: state.profiles.filter((p) => p.is_participant).map((p) => ({
        perfil: perfilCompleto(p), fotoUrl: p.avatar_path ? api.avatarUrl(p.avatar_path) : null,
      })),
      fijarVista,
      alLimpiar: (fn) => state.cleanups.push(fn),
      vivo,
      reducido: reducidoActivo,
    });
  } catch (e) {
    if (!vivo()) return;
    console.warn(e);
    fijarVista(h('section', { class: 'panel narrow stack' },
      h('p', {}, 'No se pudo abrir esta pantalla.'),
      h('button', { type: 'button', class: 'btn', onclick: () => { location.hash = '#/'; } }, 'Volver al inicio')));
  }
}

// ---------------------------------------------------------------------------
// Inicio: contador + todos los participantes
// ---------------------------------------------------------------------------
function viewInicio() {
  const s = state.settings;
  const yo = state.me;
  const participantes = state.profiles.filter((p) => p.is_participant);
  const abierto = sorteoAbierto();
  const chip = (texto) => h('span', { class: 'chip' }, texto);
  const misDeseos = contarDeseos(yo.id);

  const tarjetaSorteo = h('section', { class: 'pcard pcard-sorteo' },
    iconoLinea('sorteo'),
    h('h2', { class: 'rotulo' }, 'El sorteo'),
    abierto ? h('p', {}, 'Ya se abrió. Es hora de saber a quién le vas a regalar.')
      : h('p', {}, `Se abre el ${fechaLarga(s.draw_at)}`),
    abierto ? null : contador(dateOf(s.draw_at), () => render()),
    abierto && yo.is_participant
      ? h('div', { class: 'acciones' }, h('a', { class: 'btn big btn-revelar', href: '#/sorteo' }, 'Mira quién te salió')) : null,
    h('div', { class: 'meta' },
      chip(`Intercambio: ${fechaLarga(s.event_at)}`),
      chip(`Monto mínimo ${fmtCLP(s.min_amount)}`)));

  const tarjetaLista = yo.is_participant ? h('section', { class: 'pcard' },
    iconoLinea('lista'),
    h('h2', { class: 'rotulo' }, 'Mi lista'),
    h('p', { class: 'grande' }, `${misDeseos} de 3 deseos`),
    h('p', {}, misDeseos === 0 ? 'Aún está en blanco: cuéntale a tu amigo secreto qué te gusta.'
      : misDeseos < 3 ? 'Todavía te caben deseos.' : 'Lista completa.'),
    h('div', { class: 'acciones' }, h('a', { class: 'btn', href: '#/mi-lista' }, isLocked() ? 'Ver mi lista' : 'Editar mi lista'))) : null;

  const seccionColeccion = h('div', { id: 'coleccion', class: 'titulo-seccion' },
    h('h2', {}, 'La colección'),
    h('span', { class: 'muted small' }, `${participantes.length} cartas`));

  const tarjetaColeccion = h('section', { class: 'pcard' },
    iconoLinea('coleccion'),
    h('h2', { class: 'rotulo' }, 'La colección'),
    h('p', { class: 'grande' }, `${participantes.length} cartas`),
    h('p', {}, 'Tus amigos, en forma de carta.'),
    h('div', { class: 'acciones' }, h('button', {
      type: 'button', class: 'btn',
      onclick: () => seccionColeccion.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
    }, 'Ver las cartas')));

  const cartas = participantes.map((p, i) => {
    const propio = esYo(p.id);
    const li = h('li', {}, cartaDe(p, {
      deseos: contarDeseos(p.id), propio, href: propio ? '#/mi-lista' : `#/amigo/${p.id}`, tam: 'md',
    }));
    li.style.setProperty('--i', String(i));
    return li;
  });

  fijarVista(
    mensajeNavidad(),
    h('div', { class: 'saludo' }, h('h1', {}, `Hola, ${yo.display_name}`), h('p', {}, 'Esto es lo que hay hoy en el grupo.')),
    entradaQuienParte(),
    h('div', { class: 'portada' }, tarjetaSorteo, tarjetaLista, tarjetaColeccion),
    seccionColeccion,
    bienvenida('coleccion', 'Bienvenido a la colección',
      'Cada carta es un amigo. Tócala para ver su lista de deseos, o agárrala y muévela.'),
    cartas.length ? h('ul', { class: 'coleccion' }, cartas) : h('p', { class: 'muted' }, 'Aún no hay participantes.'));
  precargarBanners(participantes.map((p) => p.tema));
  precargarCartas(participantes.map((p) => perfilCompleto(p)).filter((p) => !p.avatar_path));   // en segundo plano: ilustraciones de las cartas visibles; al tocar una carta el banner ya está en caché
}

// ---------------------------------------------------------------------------
// Lista de deseos
// ---------------------------------------------------------------------------
function formDeseo({ owner, wish, position, onCancel }) {
  const titulo = h('input', { type: 'text', required: true, maxlength: 80, value: wish ? wish.title : '', 'aria-label': 'Título del deseo' });
  const url = h('input', { type: 'text', maxlength: 500, value: wish && wish.url ? wish.url : '', placeholder: 'https://…', 'aria-label': 'Link (opcional)' });
  const notas = h('textarea', { maxlength: 200, 'aria-label': 'Notas (opcional)' }, wish && wish.notes ? wish.notes : '');
  const boton = h('button', { type: 'submit', class: 'btn small' }, 'Guardar');
  return h('form', {
    class: 'nota nota-form stack',
    onsubmit: async (ev) => {
      ev.preventDefault();
      let link = null;
      try { link = normalizeUrl(url.value); } catch (e) { toast(e.message, 'err'); return; }
      boton.disabled = true;
      const res = await api.saveWish({
        id: wish ? wish.id : null, user_id: owner.id, position,
        title: titulo.value.trim(), url: link, notes: notas.value.trim() || null,
      });
      if (res.error) { boton.disabled = false; toast(errorText(res.error), 'err'); return; }
      await refrescarDeseos();
      toast('Deseo guardado');
      await render();
    },
  },
  h('div', {}, h('label', {}, 'Qué te gustaría recibir'), titulo),
  h('div', {}, h('label', {}, 'Link (opcional)'), url),
  h('div', {}, h('label', {}, 'Notas (opcional)'), notas),
  h('div', { class: 'row' }, boton, h('button', { type: 'button', class: 'btn btn-ghost small', onclick: onCancel }, 'Cancelar')));
}

async function mover(w, lista, delta) {
  const destino = w.position + delta;
  const otro = lista.find((x) => x.position === destino);
  const res = otro ? await api.swapWishes(w.id, otro.id) : await api.moveWish(w.id, destino);
  if (res.error) { toast(errorText(res.error), 'err'); return; }
  await refrescarDeseos();
  await render();
}

function listaDeseos(owner, puedeEditar) {
  const caja = h('div', { class: 'notas-lista' });
  const lista = state.wishes.filter((w) => w.user_id === owner.id).sort((a, b) => a.position - b.position);
  const slots = {};                                          // posición -> elemento mostrado

  const pintar = () => {
    clear(caja);
    if (!lista.length) {
      caja.append(puedeEditar
        ? h('div', { class: 'vacio-msg' }, h('strong', {}, 'Tu lista aún está vacía'),
          'Cuéntale a tu amigo secreto qué te haría feliz: tienes 3 espacios.')
        : h('div', { class: 'vacio-msg' }, h('strong', {}, 'Esta lista todavía está en blanco'),
          'Vuelve más tarde.'));
    }
    for (const pos of [1, 2, 3]) {
      const w = lista.find((x) => x.position === pos);
      let el = null;
      if (w) {
        const dominio = domainOf(w.url);
        el = h('div', { class: 'nota' },
          h('span', { class: 'ficha-num', 'aria-hidden': 'true' }, String(pos)),
          h('div', { class: 'cuerpo' },
            h('div', { class: 'titulo' }, w.title),
            w.notes ? h('div', { class: 'notas' }, w.notes) : null,
            h('div', { class: 'acciones' },
              w.url ? h('a', {
                class: 'btn btn-ghost small', href: w.url, target: '_blank', rel: 'noopener noreferrer',
                'aria-label': `Ver "${w.title}"${dominio ? ` en ${dominio}` : ''}`,
              }, `Ver${dominio ? ` · ${dominio}` : ''}`) : null,
              puedeEditar ? h('button', { type: 'button', class: 'btn btn-ghost small', onclick: () => editar(w, pos) }, 'Editar') : null,
              puedeEditar && pos > 1 ? h('button', { type: 'button', class: 'btn btn-ghost small', 'aria-label': `Subir "${w.title}"`, onclick: () => mover(w, lista, -1) }, 'Subir') : null,
              puedeEditar && pos < 3 ? h('button', { type: 'button', class: 'btn btn-ghost small', 'aria-label': `Bajar "${w.title}"`, onclick: () => mover(w, lista, 1) }, 'Bajar') : null,
              puedeEditar ? h('button', {
                type: 'button', class: 'btn btn-danger small',
                onclick: async () => {
                  if (!confirm(`¿Borrar "${w.title}"?`)) return;
                  const res = await api.deleteWish(w.id);
                  if (res.error) { toast(errorText(res.error), 'err'); return; }
                  await refrescarDeseos();
                  await render();
                },
              }, 'Borrar') : null)));
      } else if (puedeEditar) {
        el = h('div', { class: 'nota libre' },
          h('span', { class: 'ficha-num', 'aria-hidden': 'true' }, String(pos)),
          h('div', { class: 'cuerpo' },
            h('div', {}, 'Espacio libre'),
            h('div', { class: 'acciones' },
              h('button', { type: 'button', class: 'btn small', onclick: () => editar(null, pos) }, 'Agregar deseo'))));
      }
      slots[pos] = el;
      if (el) caja.append(el);
    }
  };

  function editar(wish, position) {
    pintar();
    const form = formDeseo({ owner, wish, position, onCancel: pintar });
    slots[position].replaceWith(form);
    form.querySelector('input')?.focus();
  }

  pintar();
  return caja;
}

function viewMiLista() {
  if (!state.me.is_participant) { fijarVista(h('section', { class: 'panel' }, h('p', {}, 'No participas en el sorteo, así que no tienes lista.'))); return; }
  const bloqueada = isLocked();
  fijarVista(
    portadaPerfil(state.me, {
      titulo: 'Mi lista', propio: true,
      datos: [
        h('p', {}, `${contarDeseos(state.me.id)} de 3 deseos. Monto mínimo del regalo: ${fmtCLP(state.settings.min_amount)}.`),
        bloqueada ? h('p', { class: 'error' }, 'La edición está cerrada: ya no puedes cambiar tu lista.')
          : h('p', { class: 'small muted' }, `Podrás editarla hasta el ${fechaLarga(state.settings.edit_lock_at)}`),
      ],
    }),
    bienvenida('lista', 'Tu lista',
      'Anota hasta 3 cosas que te harían feliz. Tu amigo secreto las va a leer, así que sé claro.'),
    h('section', { class: 'notas-seccion' }, listaDeseos(state.me, !bloqueada)));
}

function viewAmigo(id) {
  const p = perfilDe(id);
  if (!p) { fijarVista(h('section', { class: 'panel' }, h('p', {}, 'No se encontró a esa persona.'), h('a', { class: 'btn', href: '#/' }, 'Volver'))); return; }
  if (esYo(p.id)) { location.replace('#/mi-lista'); return; }
  const moderar = state.me.is_admin;
  fijarVista(
    h('a', { class: 'vinculo-volver', href: '#/' }, '← Volver a la colección'),
    portadaPerfil(p, {
      titulo: `Deseos de ${p.display_name}`,
      datos: [
        h('p', {}, `${contarDeseos(p.id)} de 3 deseos. Monto mínimo del regalo: ${fmtCLP(state.settings.min_amount)}.`),
        moderar ? h('p', { class: 'small muted' }, 'Moderación de administrador: puedes editar y borrar.') : null,
      ],
    }),
    h('section', { class: 'notas-seccion' }, listaDeseos(p, moderar)));
}

// ---------------------------------------------------------------------------
// Sorteo: espera, cartas boca abajo, carrusel y revelación
// ---------------------------------------------------------------------------
const reducidoActivo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const claveVisto = () => `amigos-sorteo-visto-${state.me.id}`;
// Ya vio su resultado en este navegador (solo se guarda un "1": nunca a quién le tocó). En la demo solo vale mientras no se recarga.
const yaRevelo = () => {
  if (state.reveladas.has(state.me.id)) return true;
  if (DEMO) return false;
  try { return localStorage.getItem(claveVisto()) === '1'; } catch { return false; }
};
const marcarRevelo = () => {
  state.reveladas.add(state.me.id);
  if (DEMO) return;
  try { localStorage.setItem(claveVisto(), '1'); } catch { /* sin storage: solo vale en esta sesión */ }
};

// Espera (con tope) a que carguen las imágenes dadas, para que las cartas no pasen en blanco.
function esperarImagenes(urls, maxMs = 1500) {
  const tareas = [...new Set(urls.filter(Boolean))].map((u) => new Promise((resolve) => {
    const img = new Image();
    img.onload = img.onerror = () => resolve();
    img.src = u;
  }));
  return Promise.race([Promise.all(tareas), dormir(maxMs)]);
}

function viewSorteo() {
  const yo = state.me;
  const s = state.settings;
  if (!yo.is_participant) {
    fijarVista(h('section', { class: 'panel' }, h('h1', {}, 'Sorteo'), h('p', {}, mensaje('not_participant'))));
    return;
  }
  const escena = h('section', { class: 'sorteo' }, h('div', { class: 'sorteo-fondo', 'aria-hidden': 'true' }));
  if (!sorteoAbierto()) {                                     // 1. Espera: cuenta regresiva grande
    escena.append(
      h('p', { class: 'sobretitulo' }, 'El sorteo'),
      h('h1', {}, 'Falta poco'),
      contador(dateOf(s.draw_at), () => render(), { grande: true }),
      h('p', { class: 'fecha' }, `Se abre el ${fechaLarga(s.draw_at)}`));
    fijarVista(escena);
    return;
  }

  const token = state.token;
  const area = h('div', { class: 'sorteo-area' });
  const estado = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const boton = h('button', { type: 'button', class: 'btn big btn-revelar' }, 'Mira quién te salió');
  const dorsos = h('div', { class: 'abanico-sorteo', 'aria-hidden': 'true' },
    [-26, -13, 0, 13, 26].map((grados, i) => {                // 2. Cartas boca abajo en abanico
      const dorso = crearDorso({ tam: 'md' });
      dorso.style.setProperty('--r', `${grados}deg`);
      dorso.style.setProperty('--d', `${i * 0.4}s`);
      dorso.style.zIndex = String(i < 3 ? i : 4 - i);
      return dorso;
    }));
  const intro = h('div', { class: 'sorteo-intro' },
    bienvenida('sorteo', 'Aquí se decide',
      'Cuando llegue la hora, toca el botón y deja que las cartas pasen. Es secreto: nadie más ve a quién te salió.') || '',
    h('p', { class: 'sobretitulo' }, 'El sorteo ya se abrió'),
    h('h1', {}, 'Tu amigo secreto'),
    h('p', { class: 'muted' }, 'Es secreto: solo tú ves quién te salió. Puedes volver a verlo cuando quieras.'),
    dorsos, boton);
  escena.append(intro, estado, area);

  // `vivo()` deja de ser verdadero apenas se cambia de vista, se cierra sesión o se vuelve a pintar: todo lo asíncrono de abajo
  // se detiene en silencio (sin carrusel, sonidos, confeti ni marca de "ya lo vio") en cuanto deja de serlo.
  const ctx = { escena, area, estado, vivo: () => token === state.token };
  // Al terminar: volver a ver la animación (usa el mismo resultado, sin pedirlo otra vez al servidor)
  ctx.repetir = (receptor) => async () => {
    escena.querySelector('.sorteo-banner')?.remove();
    await animarSorteo(ctx, receptor);
  };
  const pedirResultado = async () => {                         // null si falla la llamada o llega una respuesta vacía
    try {
      const res = await api.miAmigoSecreto();
      return res && res.ok && res.receiver ? res : (res || { ok: false, error: 'server' });
    } catch { return { ok: false, error: 'server' }; }
  };
  boton.addEventListener('click', async () => {
    boton.disabled = true;
    const res = await pedirResultado();
    if (!ctx.vivo()) return;
    if (!res.ok) { toast(mensaje(res.error), 'err'); boton.disabled = false; return; }
    await animarSorteo(ctx, res.receiver);
  });
  fijarVista(escena);

  if (yaRevelo()) {                                           // 5. Visitas posteriores: el resultado ya resuelto, sin animación
    escena.classList.add('en-animacion');
    pedirResultado().then(async (res) => {
      if (!ctx.vivo()) return;
      if (!res.ok) {                                           // falla o respuesta vacía: aviso y la pantalla sigue usable
        toast(mensaje(res.error), 'err');
        escena.classList.remove('en-animacion');
        return;                                                // el botón "Mira quién te salió" vuelve a pedirlo
      }
      await mostrarRevelacion(ctx, res.receiver, { animar: false });
    });
  }
}

// Carrusel de cartas + revelación. Devuelve false si el usuario cambió de página a mitad.
async function animarSorteo(ctx, receptor) {
  const { escena, area, estado, vivo } = ctx;
  if (!vivo()) return false;
  if (reducidoActivo()) return mostrarRevelacion(ctx, receptor, { animar: false });   // 6. Sin animación: directo a la revelación
  const otros = state.profiles.filter((p) => p.is_participant && p.id !== state.me.id);
  if (!otros.some((p) => p.id === receptor.id)) otros.push(receptor);       // por seguridad
  const items = otros.map((p) => ({
    perfil: perfilCompleto(p), fotoUrl: p.avatar_path ? api.avatarUrl(p.avatar_path) : null,
  }));
  const indice = otros.findIndex((p) => p.id === receptor.id);

  escena.classList.add('en-animacion');
  clear(area);
  const envoltura = h('div', { class: 'carrusel-wrap' });
  area.append(envoltura);
  estado.textContent = 'Barajando las cartas…';
  envoltura.scrollIntoView({ block: 'center', behavior: 'auto' });
  await esperarImagenes(items.filter((it) => !it.fotoUrl && usaCartaIlustrada(it.perfil)).map((it) => urlCarta(it.perfil.tema, true)));
  if (!vivo()) return false;                                  // se cambió de vista mientras cargaban las imágenes

  const carrera = correrCarrusel({
    contenedor: envoltura, items, indice,
    crearElemento: (it) => crearCarta(it.perfil, { fotoUrl: it.fotoUrl, tam: 'md', miniatura: true }),
    alCruzar: () => { if (vivo()) sonido.tic(); },
  });
  state.cleanups.push(carrera.cancelar);                      // el siguiente render lo cancela; su promesa queda sin resolver y no sigue
  const termino = await carrera.promesa;                      // ≤ 5 s; aterriza exactamente en la carta del amigo secreto
  if (!termino || !vivo()) return false;                      // el usuario cambió de página
  await dormir(700);                                          // la carta elegida queda bajo el foco
  if (!vivo()) return false;
  return mostrarRevelacion(ctx, receptor, { animar: true });
}

async function mostrarRevelacion(ctx, receptor, { animar }) {
  const { escena, area, estado, vivo } = ctx;
  if (!vivo()) return false;
  escena.classList.add('en-animacion');
  escena.querySelector('.sorteo-banner')?.remove();
  escena.append(crearFondoTema(receptor.tema));               // la pintura de su temática, a pantalla completa y oscurecida
  const volteable = crearCartaVolteable(perfilCompleto(receptor), {
    fotoUrl: receptor.avatar_path ? api.avatarUrl(receptor.avatar_path) : null,
    deseos: contarDeseos(receptor.id),
  });
  const enlace = h('a', { class: 'btn big' }, 'Ver su lista de deseos');
  enlace.setAttribute('href', `#/amigo/${receptor.id}`);       // h() solo deja pasar https:// en href; este enlace es interno
  const otra = h('button', { type: 'button', class: 'btn btn-ghost', onclick: ctx.repetir(receptor) }, 'Ver la animación otra vez');
  const bloque = h('section', { class: 'revelacion' },
    h('p', { class: 'sobretitulo' }, 'Tu amigo secreto es'),
    volteable.el,
    h('h2', { class: 'nombre-revelado' }, receptor.display_name),
    h('div', { class: 'acciones' }, enlace, otra));
  clear(area);
  area.append(bloque);
  // La marca de "ya lo vio" solo se guarda cuando la revelación se muestra de verdad.
  const mostrar = () => {
    bloque.classList.add('mostrada');
    estado.textContent = `Tu amigo secreto es ${receptor.display_name}.`;
    marcarRevelo();
  };

  if (!animar || reducidoActivo()) {                          // revelación ya resuelta: sin volteo, sin confeti
    volteable.el.classList.add('sin-anim', 'volteada');
    state.cleanups.push(activarEfecto(volteable.carta));
    mostrar();
    return true;
  }
  bloque.scrollIntoView({ block: 'center', behavior: 'auto' });
  await dormir(700);
  if (!vivo()) return false;
  sonido.voltear();
  await volteable.voltear();                                  // volteo 3D (~0,8 s)
  if (!vivo()) return false;
  state.cleanups.push(activarEfecto(volteable.carta));
  mostrar();
  const estilo = getComputedStyle(volteable.carta);
  const colores = ['#d9b26a', '#e8c98d', '#f4e2b8', estilo.getPropertyValue('--acento').trim(),
    estilo.getPropertyValue('--acento-2').trim()].filter(Boolean);
  sonido.pop();
  state.cleanups.push(lanzarConfeti({ colores, cantidad: 130 }).cancelar);   // confeti fino, ~2 s, se limpia solo
  enlace.focus({ preventScroll: true });
  return true;
}

// ---------------------------------------------------------------------------
// Cuenta
// ---------------------------------------------------------------------------
function viewCuenta() {
  fijarVista(
    h('section', { class: 'panel stack' },
      h('h1', {}, state.me.display_name),
      h('p', { class: 'muted' }, `@${state.me.username}`),
      h('h2', {}, 'Mi avatar'),
      editorApariencia(state.me, {
        permitirTema: false,
        onSaved: async () => { await cargar(); aplicarTemaUsuario(); await render(); },
      })),
    h('section', { class: 'panel stack' },
      h('h2', {}, 'Cambiar contraseña'),
      formClave({ forzado: false, onDone: async () => {} })));
}

// ---------------------------------------------------------------------------
// Administración
// ---------------------------------------------------------------------------
const aInputLocal = (iso) => {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

async function viewAdmin() {
  if (!state.me.is_admin) { location.replace('#/'); return; }
  const s = state.settings;
  const token = state.token;
  const reveladas = await api.adminEstadoReveladas();
  if (token !== state.token) return;                         // cambió la ruta mientras cargaba
  const estado = reveladas.ok ? reveladas.estado : {};
  const sorteado = reveladas.ok ? reveladas.drawn : !!s.drawn_at;

  // --- Fechas y monto ---
  const campos = {
    draw: h('input', { type: 'datetime-local', id: 'f-draw', required: true, value: aInputLocal(s.draw_at) }),
    event: h('input', { type: 'datetime-local', id: 'f-event', required: true, value: aInputLocal(s.event_at) }),
    lock: h('input', { type: 'datetime-local', id: 'f-lock', required: true, value: aInputLocal(s.edit_lock_at) }),
    monto: h('input', { type: 'number', id: 'f-monto', required: true, min: 0, step: 1000, value: String(s.min_amount) }),
  };
  const formFechas = h('form', {
    class: 'stack',
    onsubmit: async (ev) => {
      ev.preventDefault();
      const r = await api.adminSetSettings({
        drawAt: new Date(campos.draw.value).toISOString(),
        eventAt: new Date(campos.event.value).toISOString(),
        editLockAt: new Date(campos.lock.value).toISOString(),
        minAmount: Number.parseInt(campos.monto.value, 10),
      });
      if (!r.ok) { toast(mensaje(r.error), 'err'); return; }
      toast('Fechas guardadas');
      await cargar();
      await render();
    },
  },
  h('div', { class: 'form-grid' },
    h('div', {}, h('label', { for: 'f-draw' }, 'Sorteo (draw_at)'), campos.draw),
    h('div', {}, h('label', { for: 'f-event' }, 'Día del intercambio (event_at)'), campos.event),
    h('div', {}, h('label', { for: 'f-lock' }, 'Cierre de edición (edit_lock_at)'), campos.lock),
    h('div', {}, h('label', { for: 'f-monto' }, 'Monto mínimo (CLP)'), campos.monto)),
  h('p', { class: 'hint' }, 'Las horas se interpretan en la zona horaria de tu dispositivo.'),
  h('button', { type: 'submit', class: 'btn' }, 'Guardar fechas'));

  // --- Estado del sorteo ---
  const revelaron = Object.values(estado).filter(Boolean).length;
  const total = Object.keys(estado).length;
  const rehacer = h('button', {
    type: 'button', class: 'btn btn-danger',
    onclick: async () => {
      if (!confirm('¿Rehacer el sorteo? Solo se puede si nadie ha revelado su amigo todavía.')) return;
      const r = await api.adminRehacerSorteo();
      if (!r.ok) { toast(mensaje(r.error), 'err'); return; }
      toast(r.redrawn ? 'Sorteo rehecho' : 'Sorteo reiniciado: se hará a la hora fijada');
      await cargar();
      await render();
    },
  }, 'Rehacer sorteo');

  const panelSorteo = h('section', { class: 'panel stack' },
    h('h2', {}, 'Fechas y sorteo'),
    formFechas,
    h('p', {}, sorteado ? `Sorteo realizado. Ya revelaron ${revelaron} de ${total}.` : 'El sorteo aún no se ha realizado.'),
    h('p', { class: 'small muted' }, 'Aquí solo ves si cada persona ya reveló, nunca a quién le salió quién.'),
    rehacer);

  // --- Participantes ---
  const miembros = state.profiles.map((p) => {
    const clave = h('input', { type: 'password', autocomplete: 'new-password', maxlength: 72, 'aria-label': `Nueva contraseña temporal para ${p.display_name}` });
    const check = h('input', { type: 'checkbox', checked: p.is_participant, id: `part-${p.id}` });
    check.checked = p.is_participant;
    check.addEventListener('change', async () => {
      const r = await api.adminSetParticipant(p.id, check.checked);
      if (!r.ok) { check.checked = !check.checked; toast(mensaje(r.error), 'err'); return; }
      await cargar();
      await render();
    });
    return h('details', { class: 'miembro' },
      h('summary', {},
        avatar(p, 'sm'),
        h('span', { class: 'grow' }, h('strong', {}, p.display_name), ' ', h('span', { class: 'small muted' }, `@${p.username}`)),
        p.is_admin ? h('span', { class: 'badge' }, 'admin') : null,
        sorteado && p.is_participant ? h('span', { class: `badge${estado[p.id] ? ' si' : ''}` }, estado[p.id] ? 'reveló' : 'no ha revelado') : null,
        !p.is_participant ? h('span', { class: 'badge' }, 'no participa') : null),
      h('div', { class: 'detalles stack' },
        h('div', { class: 'check' }, check, h('label', { for: `part-${p.id}` }, 'Participa en el sorteo')),
        h('div', { class: 'row' },
          h('a', { class: 'btn btn-ghost small', href: esYo(p.id) ? '#/mi-lista' : `#/amigo/${p.id}` }, 'Ver / moderar lista'),
          h('button', {
            type: 'button', class: 'btn btn-ghost small',
            onclick: async () => {
              const r = await api.adminUnlock(p.id);
              toast(r.ok ? 'Usuario desbloqueado' : mensaje(r.error), r.ok ? 'ok' : 'err');
            },
          }, 'Desbloquear'),
          p.avatar_path ? h('button', {
            type: 'button', class: 'btn btn-ghost small',
            onclick: async () => {
              if (!confirm(`¿Quitar la foto de ${p.display_name}?`)) return;
              const r = await api.setAppearance({ userId: esYo(p.id) ? null : p.id, clearAvatar: true });
              if (!r.ok) { toast(mensaje(r.error), 'err'); return; }
              await api.borrarAvatar(p.avatar_path);
              await cargar();
              await render();
            },
          }, 'Quitar foto') : null),
        h('div', {},
          h('label', {}, 'Restablecer contraseña (la persona deberá cambiarla al entrar)'),
          h('div', { class: 'row' }, h('div', { class: 'grow' }, clave),
            h('button', {
              type: 'button', class: 'btn small',
              onclick: async () => {
                const r = await api.adminResetPassword(p.id, clave.value);
                if (r.ok) { clave.value = ''; toast('Contraseña restablecida'); } else toast(mensaje(r.error), 'err');
              },
            }, 'Restablecer'))),
        h('h3', {}, 'Temática y avatar'),
        editorApariencia(p, {
          textoBoton: 'Guardar apariencia',
          onSaved: async () => { await cargar(); aplicarTemaUsuario(); await render(); },
        })));
  });

  fijarVista(
    h('h1', {}, 'Administración'),
    panelSorteo,
    h('section', { class: 'panel' }, h('h2', {}, 'Personas'), miembros),
    h('section', { class: 'panel stack' },
      h('h2', {}, 'Crear usuarios'),
      h('p', {}, 'Los usuarios se crean con SQL en Supabase, como en Navidad: ',
        h('code', {}, 'supabase/amigos/02_usuarios_ejemplo.sql'),
        '. Cada persona entra con su contraseña base, la cambia y elige su avatar.')));
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------
function actualizarNavegacion(ruta) {
  topbar.hidden = false;
  document.body.classList.add('has-nav');
  topbar.querySelectorAll('.tabbar a').forEach((a) => {
    const rol = a.dataset.role;
    a.hidden = (rol === 'admin' && !state.me.is_admin) || (rol === 'participant' && !state.me.is_participant);
    const actual = a.dataset.route === ruta || (a.dataset.route === '' && ruta === 'amigo');
    if (actual) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

async function render() {
  const token = ++state.token;
  limpiar();
  try {
    if (!state.session) {
      topbar.hidden = true;
      document.body.classList.remove('has-nav');
      document.body.classList.add('en-login');
      aplicarTema(document.documentElement, TEMA_DEFECTO);
      viewLogin();
      return;
    }
    if (!state.loaded) {
      fijarVista(h('p', { class: 'loading' }, 'Cargando…'));
      await cargar();
      if (token !== state.token) return;
    }
    if (!state.me) {
      fijarVista(h('section', { class: 'panel narrow stack' },
        h('h1', {}, 'Sin acceso'),
        h('p', {}, 'Tu usuario no pertenece a Loh\' the rial.'),
        h('button', { type: 'button', class: 'btn', onclick: cerrarSesion }, 'Salir')));
      return;
    }
    document.body.classList.remove('en-login');
    aplicarTemaUsuario();
    if (state.me.must_change_password) { viewSetup(1); return; }
    if (!state.me.setup_done) { viewSetup(2); return; }

    const [ruta = '', arg] = location.hash.replace(/^#\/?/, '').split('/');
    actualizarNavegacion(ruta);
    switch (ruta) {
      case '': viewInicio(); break;
      case 'amigo': viewAmigo(arg); break;
      case 'mi-lista': viewMiLista(); break;
      case 'sorteo': viewSorteo(); break;
      case 'quien-parte': await viewQuienParte(); break;
      case 'cuenta': viewCuenta(); break;
      case 'admin': await viewAdmin(); break;
      default: location.replace('#/');
    }
  } catch (e) {
    console.error(e);
    fijarVista(h('section', { class: 'panel narrow stack' },
      h('h1', {}, 'Algo salió mal'),
      h('p', {}, errorText(e)),
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: () => { state.loaded = false; render(); } }, 'Reintentar'),
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: cerrarSesion }, 'Salir'))));
  }
}

async function boot() {
  window.addEventListener('hashchange', () => { render(); });
  document.getElementById('logout-btn').addEventListener('click', cerrarSesion);
  const btnSonido = document.getElementById('sonido-btn');
  const pintarSonido = () => btnSonido.setAttribute('aria-pressed', String(sonido.sonidoActivo()));
  btnSonido.addEventListener('click', () => { sonido.alternarSonido(); pintarSonido(); });
  pintarSonido();
  document.addEventListener('click', (ev) => {                 // clic suave en botones principales
    if (ev.target.closest && ev.target.closest('.btn:not(.btn-ghost):not([disabled]), .tabbar a')) sonido.clic();
  });
  state.session = await api.getSession();
  await render();
}

boot();
