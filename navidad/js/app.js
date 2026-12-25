// Buzón de Navidad · aplicación principal (SPA con rutas por hash, compatible con GitHub Pages)
// Con ?demo=1 usa demo.js (datos inventados en memoria, sin Supabase) en lugar de api.js. Sin ?demo=1 demo.js no se carga.
import {
  h, clear, normalizeUrl, domainOf, fmtCLP, fmtDate, capitalize, mmss, cookie, toast, errorText,
} from '../../js/ui.js';
import { initSnow } from './snow.js';
import { APP_NAME, TIME_ZONE } from '../../js/config.js';
import { ICONS } from './iconos.js';
import { motivoDe, motivoPorId, urlBanner, urlFondo } from './motivos.js';
import { crearCarta, activarEfecto, precargarCartas } from './carta.js';

const DEMO = new URLSearchParams(location.search).get('demo') === '1';
// api.js / demo.js se cargan en arrancar() (sin top-level await, para navegadores antiguos); nada los usa antes.
let api;
let sb, login, logout, getSession, loadAll, loadWishes, saveWish, deleteWish,
  moveWishTo, swapWishes, changePassword, adminResetPassword, adminUnlock, setIcon;

const app = document.getElementById('app');
const topbar = document.getElementById('topbar');

const state = {
  session: null,
  me: null,
  settings: null,
  profiles: [],
  wishes: [],
  loaded: false,
};

let snow;
let timers = [];

// Inserta en <main> ignorando null/false (evita que aparezca el texto "null")
const put = (...nodes) => app.append(...nodes.flat().filter((n) => n != null && n !== false));

// ---------------------------------------------------------------------
// Utilidades de estado
// ---------------------------------------------------------------------
const participants = () =>
  state.profiles
    .filter((p) => p.is_participant)
    .sort((a, b) => a.display_name.localeCompare(b.display_name, 'es'));

const wishesOf = (userId) =>
  state.wishes.filter((w) => w.user_id === userId).sort((a, b) => a.position - b.position);

const profileByUsername = (username) => state.profiles.find((p) => p.username === username);

const isLocked = () => state.settings && Date.now() >= new Date(state.settings.edit_lock_at).getTime();

const canEdit = (owner) => state.me.is_admin || (owner.id === state.me.id && !isLocked());

function lastEditableDay() {
  const lockAt = new Date(state.settings.edit_lock_at).getTime() - 1;
  return fmtDate(lockAt, { weekday: 'long', day: 'numeric', month: 'long' });
}

function addTimer(fn, ms) {
  fn();
  timers.push(setInterval(fn, ms));
}

function stopTimers() {
  timers.forEach(clearInterval);
  timers = [];
}

function go(path) {
  if (location.hash === path) render();
  else location.hash = path;
}

async function refresh() {
  const data = await loadAll();
  state.settings = data.settings;
  state.profiles = data.profiles;
  state.wishes = data.wishes;
  state.me = state.profiles.find((p) => p.id === state.session.user.id) || null;
  state.loaded = true;
}

async function refreshWishes() {
  state.wishes = await loadWishes();
}

function resetState() {
  Object.assign(state, { session: null, me: null, settings: null, profiles: [], wishes: [], loaded: false });
}

// ---------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------
function parseRoute() {
  const clean = location.hash.replace(/^#\/?/, '');
  const [name = '', param = ''] = clean.split('/');
  let decoded = '';
  try { decoded = decodeURIComponent(param); } catch { decoded = ''; }
  return { name, param: decoded };
}

async function render() {
  stopTimers();

  if (!state.session) {
    setNav(false);
    renderLogin();
    return;
  }

  if (!state.loaded) {
    try {
      await refresh();
    } catch (err) {
      toast(errorText(err), 'error');
      await logout();
      resetState();
      setNav(false);
      renderLogin();
      return;
    }
  }

  if (!state.me) {
    toast('Tu usuario no tiene perfil. Habla con el administrador.', 'error');
    await logout();
    resetState();
    renderLogin();
    return;
  }

  const { name, param } = parseRoute();

  if (state.me.must_change_password && name !== 'cuenta') {
    location.replace('#/cuenta');
    return;
  }

  setNav(true, name);

  switch (name) {
    case '':
      renderHome();
      break;
    case 'persona':
      renderPerson(param);
      break;
    case 'mi-lista':
      if (state.me.is_participant) renderEditor(state.me);
      else go('#/');
      break;
    case 'editar': {
      const owner = profileByUsername(param);
      if (state.me.is_admin && owner) renderEditor(owner);
      else go('#/');
      break;
    }
    case 'cuenta':
      renderAccount();
      break;
    case 'entrega':
      renderEntrega();
      break;
    case 'admin':
      if (state.me.is_admin) renderAdmin();
      else go('#/');
      break;
    default:
      renderNotFound();
  }
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function setNav(visible, route = '') {
  topbar.hidden = !visible;
  document.body.classList.toggle('has-nav', visible);
  if (visible) document.body.classList.remove('en-login');
  if (!visible || !state.me) return;
  topbar.querySelectorAll('[data-role="admin"]').forEach((a) => (a.hidden = !state.me.is_admin));
  topbar.querySelectorAll('[data-role="participant"]').forEach((a) => (a.hidden = !state.me.is_participant));
  const active = route === 'persona' ? '' : route === 'editar' ? 'admin' : route;
  topbar.querySelectorAll('[data-route]').forEach((a) => {
    if (a.dataset.route === active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const locked = state.me.must_change_password;
  topbar.querySelectorAll('.tabbar a').forEach((a) => {
    a.classList.toggle('disabled', locked && a.dataset.route !== 'cuenta');
  });
}

function setTitle(text) {
  document.title = text ? `${text} · ${APP_NAME}` : `${APP_NAME} · Amigo Secreto`;
}

// ---------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------
function renderLogin() {
  const volverPortada = h('a', { class: 'volver-portada' }, '← Volver a druu');
  volverPortada.setAttribute('href', '../');   // h() solo deja pasar https:// en href; este enlace es interno
  setTitle('Ingresar');
  clear(app);
  document.body.classList.add('en-login');

  const msg = h('p', { class: 'form-msg', role: 'alert' });
  const user = h('input', {
    id: 'login-user', name: 'username', autocomplete: 'username', autocapitalize: 'none',
    spellcheck: 'false', maxlength: 30, required: true, placeholder: 'tu usuario',
  });
  const pass = h('input', {
    id: 'login-pass', name: 'password', type: 'password', autocomplete: 'current-password',
    maxlength: 72, required: true,
  });
  const showBtn = h('button', {
    type: 'button', class: 'input-addon', 'aria-pressed': 'false', 'aria-label': 'Mostrar contraseña',
    onclick: () => {
      const show = pass.type === 'password';
      pass.type = show ? 'text' : 'password';
      showBtn.textContent = show ? 'Ocultar' : 'Ver';
      showBtn.setAttribute('aria-pressed', String(show));
    },
  }, 'Ver');
  const consent = h('input', { id: 'login-consent', type: 'checkbox', checked: cookie.get('cookies_ok') === '1' });
  const submit = h('button', { type: 'submit', class: 'btn btn-block' }, 'Entrar');

  let lockTimer = null;
  function startLock(untilIso) {
    const until = new Date(untilIso).getTime();
    clearInterval(lockTimer);
    submit.disabled = true;
    const update = () => {
      const left = until - Date.now();
      if (left <= 0) {
        clearInterval(lockTimer);
        submit.disabled = false;
        submit.textContent = 'Entrar';
        msg.textContent = 'Ya puedes intentarlo de nuevo.';
        msg.className = 'form-msg info';
        return;
      }
      submit.textContent = `Bloqueado ${mmss(left)}`;
      msg.textContent = `Demasiados intentos fallidos. Espera ${mmss(left)} para volver a intentar.`;
      msg.className = 'form-msg error';
    };
    update();
    lockTimer = setInterval(update, 1000);
    timers.push(lockTimer);
  }

  const form = h('form', {
    class: 'panel login-card', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      msg.textContent = '';
      msg.className = 'form-msg';
      const username = user.value.trim().toLowerCase();
      const password = pass.value;

      if (!/^[a-z0-9_]{3,30}$/.test(username) || !password) {
        msg.textContent = 'Escribe tu usuario y contraseña.';
        msg.classList.add('error');
        return;
      }
      if (!consent.checked) {
        msg.textContent = 'Debes aceptar las cookies esenciales para ingresar.';
        msg.classList.add('error');
        consent.focus();
        return;
      }

      cookie.set('cookies_ok', '1');
      submit.disabled = true;
      submit.textContent = 'Entrando…';

      const result = await login(username, password);

      if (result.ok) {
        state.session = await getSession();
        state.loaded = false;
        pass.value = '';
        go('#/');
        return;
      }

      submit.disabled = false;
      submit.textContent = 'Entrar';
      pass.value = '';

      if (result.error === 'locked' && result.lockedUntil) {
        startLock(result.lockedUntil);
      } else if (result.error === 'invalid') {
        const r = result.remaining;
        msg.textContent = r
          ? `Usuario o contraseña incorrectos. Te ${r === 1 ? 'queda 1 intento' : `quedan ${r} intentos`}.`
          : 'Usuario o contraseña incorrectos.';
        msg.classList.add('error');
        pass.focus();
      } else if (result.error === 'network') {
        msg.textContent = 'Sin conexión. Revisa tu internet.';
        msg.classList.add('error');
      } else {
        msg.textContent = 'Ocurrió un error. Intenta en unos minutos.';
        msg.classList.add('error');
      }
    },
  },
    h('label', { for: 'login-user' }, 'Usuario'),
    user,
    h('label', { for: 'login-pass' }, 'Contraseña'),
    h('div', { class: 'input-group' }, pass, showBtn),
    h('label', { class: 'check', for: 'login-consent' },
      consent,
      h('span', {}, 'Acepto el uso de cookies esenciales para mantener mi sesión. No se usan para publicidad ni seguimiento.'),
    ),
    msg,
    submit,
    h('div', { class: 'login-foot' },
      h('button', { type: 'button', class: 'icon-btn', 'data-snow-toggle': true, 'aria-pressed': 'true', title: 'Nieve' }, '\u2744\uFE0E'),
      h('span', { class: 'muted small' }, '¿Olvidaste tu contraseña? Pídele al administrador que la restablezca.'),
    ),
  );

  put(h('section', { class: 'login' },
    h('header', { class: 'login-cabecera' },
      h('h1', { class: 'logo-serif' }, 'Buzón de Navidad'),
      h('div', { class: 'logo-linea', 'aria-hidden': 'true' }, h('span', { class: 'rombo' })),
      h('p', { class: 'lema' }, 'Las listas de deseos de la familia'),
    ),
    form,
    DEMO ? demoAccesos() : null,
    volverPortada,
  ));
  snow?.syncButtons();
  user.focus();

  // Solo en la demo: botones para entrar rápido con los usuarios inventados
  function demoAccesos() {
    return h('div', { class: 'demo-accesos' },
      h('p', { class: 'muted small' }, `Entrar rápido (clave: ${api.demoInfo.clave}):`),
      h('div', { class: 'demo-botones' }, api.demoInfo.usuarios.map((u) => h('button', {
        type: 'button', class: 'btn btn-ghost btn-small',
        onclick: () => { user.value = u.username; pass.value = api.demoInfo.clave; consent.checked = true; form.requestSubmit(); },
      }, u.etiqueta))));
  }
}

// ---------------------------------------------------------------------
// Inicio: familia
// ---------------------------------------------------------------------
function eventBanner() {
  const eventAt = new Date(state.settings.event_at).getTime();
  const countdown = h('div', { class: 'countdown', role: 'timer' });
  const sep = () => h('span', { class: 'sep', 'aria-hidden': 'true' }, ':');
  // Las unidades se crean una sola vez; cada segundo solo cambia el texto que varía
  const mkUnit = (cls) => {
    const num = h('strong', {}, '');
    const label = h('span', {}, '');
    return { num, label, el: h('div', { class: `unit ${cls}` }, num, label) };
  };
  const u = { d: mkUnit('u-d'), h: mkUnit('u-h'), m: mkUnit('u-m'), s: mkUnit('u-s') };
  u.s.el.setAttribute('aria-hidden', 'true'); // los segundos no se anuncian
  const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const pad2 = (n) => String(n).padStart(2, '0');
  const fin = h('strong', { class: 'fin' }, '');
  let modo = null; // 'cuenta' | 'hoy' | 'fin'
  let etiqueta = '';

  addTimer(() => {
    const diff = eventAt - Date.now();
    if (diff <= 0) {
      const nuevo = diff > -86400000 ? 'hoy' : 'fin';
      if (modo !== nuevo) {
        modo = nuevo;
        etiqueta = '';
        clear(countdown);
        setText(fin, nuevo === 'hoy' ? '¡Hoy es el intercambio!' : '¡Feliz Navidad!');
        countdown.classList.remove('en-cuenta');
        countdown.append(fin);
        countdown.removeAttribute('aria-label');
      }
      return;
    }
    if (modo !== 'cuenta') {
      modo = 'cuenta';
      clear(countdown);
      countdown.classList.add('en-cuenta');
      countdown.append(u.d.el, sep(), u.h.el, sep(), u.m.el, sep(), u.s.el);
    }
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    setText(u.d.num, String(days));
    setText(u.d.label, days === 1 ? 'día' : 'días');
    setText(u.h.num, pad2(hours));
    setText(u.h.label, hours === 1 ? 'hora' : 'horas');
    setText(u.m.num, pad2(mins));
    setText(u.m.label, 'min');
    setText(u.s.num, pad2(secs));
    setText(u.s.label, 'seg');
    const aria = `Faltan ${days} ${days === 1 ? 'día' : 'días'}, ${hours} h y ${mins} min`;
    if (aria !== etiqueta) { etiqueta = aria; countdown.setAttribute('aria-label', aria); }
  }, 1000);

  const dateText = capitalize(fmtDate(eventAt, { weekday: 'long', day: 'numeric', month: 'long' }));

  return h('section', { class: 'event' },
    h('div', {}, h('p', { class: 'event-rotulo' }, 'Cuenta regresiva'), countdown),
    h('div', { class: 'event-datos' },
      h('div', { class: 'event-item' }, h('small', {}, 'Intercambio'), h('strong', {}, dateText)),
      h('div', { class: 'event-item' }, h('small', {}, 'Monto mínimo'), h('strong', {}, fmtCLP(state.settings.min_amount)))),
  );
}

function editNotice() {
  if (isLocked()) {
    return h('p', { class: 'notice notice-locked' }, 'Las listas ya están cerradas. ¡A comprar regalos!');
  }
  return h('p', { class: 'notice' }, `Puedes editar tu lista hasta el ${lastEditableDay()}.`);
}

/** Estado de las listas: visible en la ficha de cada persona. */
function estadoLista() {
  return isLocked()
    ? h('span', { class: 'estado estado-cerrada' }, state.me.is_admin ? 'Lista cerrada para la familia' : 'Lista cerrada: ya no se puede editar')
    : h('span', { class: 'estado' }, `Abierta hasta el ${lastEditableDay()}`);
}

/** Fecha (AAAA-MM-DD) de un instante en la zona del evento (America/Santiago), sin depender de la zona del aparato. */
function diaEnZona(ms) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

/** El Modo entrega aparece desde las 00:00 (hora de Chile) del día del evento. */
function entregaDisponible() {
  return diaEnZona(Date.now()) >= diaEnZona(new Date(state.settings.event_at).getTime());
}

function botonEntrega() {
  if (!entregaDisponible()) return null;
  return h('div', { class: 'actions' }, h('a', { class: 'btn', href: '#/entrega' }, 'Modo entrega'));
}

function renderHome() {
  setTitle('Familia');
  clear(app);

  const people = participants();
  const done = people.filter((p) => wishesOf(p.id).length === 3).length;

  const cards = people.map((p, i) => {
    const carta = crearCarta(p, {
      deseos: wishesOf(p.id).length, propio: p.id === state.me.id, tam: 'md',
      href: `#/persona/${encodeURIComponent(p.username)}`,
    });
    activarEfecto(carta);
    const li = h('li', {}, carta);
    li.style.setProperty('--i', String(i));
    return li;
  });
  precargarCartas(people);

  put(
    h('section', { class: 'saludo' },
      h('h1', { class: 'title' }, `¡Hola, ${state.me.display_name}!`),
      h('p', { class: 'lead' }, 'Elige una carta para ver la lista de deseos de esa persona.'),
    ),
    eventBanner(),
    editNotice(),
    h('div', { class: 'section-row' },
      h('h2', {}, 'La familia'),
      h('span', { class: 'muted small' }, `${done} de ${people.length} listas completas`),
    ),
    h('ul', { class: 'coleccion' }, cards),
    botonEntrega(),
  );
}

// ---------------------------------------------------------------------
// Lista de una persona (solo lectura)
// ---------------------------------------------------------------------
function wishCard(w) {
  const domain = w.url ? domainOf(w.url) : '';
  return h('article', { class: 'nota wish' },
    h('span', { class: 'ficha-num', 'aria-label': `Prioridad ${w.position}` }, String(w.position)),
    h('div', { class: 'cuerpo wish-body' },
      h('h3', {}, w.title),
      w.notes ? h('p', { class: 'notas wish-notes' }, w.notes) : null,
      w.url && domain
        ? h('div', { class: 'acciones' }, h('a', { class: 'btn btn-small btn-link', href: w.url, target: '_blank', rel: 'noopener noreferrer nofollow' },
          `Ver en ${domain} ↗`))
        : null,
    ),
  );
}

/** Banner del motivo (pintura si existe, degradado si no), rótulo y carta de la persona. */
function perfilPortada(person, titulo, subtitulo, conDeseos = true) {
  const motivo = motivoDe(person.username);
  const url = urlBanner(motivo);
  const banner = h('div', { class: `banner-tema${url ? ' con-imagen' : ''}`, 'data-motivo': motivo });
  if (url) {
    const img = h('img', { class: 'banner-foto', alt: '', decoding: 'async', draggable: 'false' });
    img.addEventListener('load', () => img.classList.add('lista'), { once: true });
    img.addEventListener('error', () => { img.remove(); banner.classList.remove('con-imagen'); }, { once: true });   // respaldo: degradado
    img.src = url;
    banner.append(img);
    if (img.complete && img.naturalWidth > 0) img.classList.add('lista');
  }
  banner.append(h('div', { class: 'banner-rotulo' }, h('h1', {}, titulo), h('p', {}, subtitulo)));
  const carta = crearCarta(person, { deseos: conDeseos ? wishesOf(person.id).length : null, propio: person.id === state.me.id, tam: 'md' });
  activarEfecto(carta);
  return h('section', { class: 'perfil-portada' }, banner, h('div', { class: 'perfil-carta' }, carta));
}

function renderPerson(username) {
  const person = profileByUsername(username);
  if (!person || !person.is_participant) return renderNotFound();
  setTitle(person.display_name);
  clear(app);

  const list = wishesOf(person.id);
  const isMe = person.id === state.me.id;

  put(
    h('a', { class: 'back', href: '#/' }, '← Volver a la familia'),
    perfilPortada(person, isMe ? 'Mi lista de deseos' : `Deseos de ${person.display_name}`, 'Ordenados por prioridad'),
    h('div', { class: 'perfil-datos' },
      estadoLista(),
      h('p', { class: 'muted' }, 'El 1 es el que más quiere.'),
    ),
    list.length
      ? h('div', { class: 'notas-lista wishes' }, list.map(wishCard))
      : h('div', { class: 'vacio-msg empty' },
        h('strong', {}, isMe ? 'Aún no agregas deseos' : `${person.display_name} aún no agrega deseos`),
        h('span', {}, isMe && canEdit(person) ? 'Agrégalos desde "Editar mi lista".' : 'Cuando los agregue aparecerán aquí.')),
    h('div', { class: 'actions' },
      isMe && canEdit(person) ? h('a', { class: 'btn', href: '#/mi-lista' }, 'Editar mi lista') : null,
      state.me.is_admin ? h('a', { class: 'btn btn-ghost', href: `#/editar/${encodeURIComponent(person.username)}` }, 'Editar (admin)') : null,
    ),
  );
}

// ---------------------------------------------------------------------
// Editor de lista
// ---------------------------------------------------------------------
function renderEditor(owner) {
  const isMe = owner.id === state.me.id;
  setTitle(isMe ? 'Mi lista' : `Editar ${owner.display_name}`);
  clear(app);

  const editable = canEdit(owner);
  const slots = h('div', { class: 'slots' });
  for (let pos = 1; pos <= 3; pos++) slots.append(slotForm(owner, pos, editable));

  put(
    isMe
      ? h('a', { class: 'back', href: `#/persona/${encodeURIComponent(owner.username)}` }, '← Ver cómo la ven los demás')
      : h('a', { class: 'back', href: '#/admin' }, '← Volver a administración'),
    perfilPortada(owner, isMe ? 'Mi lista de deseos' : `Lista de ${owner.display_name}`, 'Hasta 3 deseos', false),
    h('div', { class: 'perfil-datos' },
      estadoLista(),
      h('p', { class: 'muted' }, 'El #1 es tu favorito. Usa ↑ ↓ para cambiar el orden.'),
    ),
    !editable
      ? h('p', { class: 'notice notice-locked' }, 'La edición está cerrada. Tu lista quedó guardada así.')
      : isMe && !state.me.is_admin
        ? h('p', { class: 'notice' }, `Puedes editar hasta el ${lastEditableDay()}.`)
        : null,
    slots,
  );
}

function slotForm(owner, pos, editable) {
  const wish = wishesOf(owner.id).find((w) => w.position === pos);
  const card = h('section', { class: `nota slot${wish ? '' : ' slot-empty'}${editable ? '' : ' slot-cerrada'}`, 'aria-label': `Deseo número ${pos}` });

  const replaceSelf = () => card.replaceWith(slotForm(owner, pos, canEdit(owner)));

  // Espacio vacío: botón para agregar
  if (!wish && editable && !card.dataset.open) {
    card.append(
      h('div', { class: 'slot-head' }, h('span', { class: 'ficha-num' }, String(pos)), h('h2', {}, `Deseo #${pos}`)),
      h('button', {
        type: 'button', class: 'btn btn-ghost btn-block add-btn',
        onclick: () => {
          clear(card);
          card.dataset.open = '1';
          buildForm();
        },
      }, '+ Agregar deseo'),
    );
    return card;
  }

  if (!wish && !editable) {
    card.append(
      h('div', { class: 'slot-head' }, h('span', { class: 'ficha-num' }, String(pos)), h('h2', {}, `Deseo #${pos}`)),
      h('p', { class: 'muted' }, 'Sin deseo.'),
    );
    return card;
  }

  buildForm();
  return card;

  function buildForm() {
    const ids = { t: `t${pos}`, u: `u${pos}`, n: `n${pos}` };
    const title = h('input', { id: ids.t, maxlength: 80, required: true, placeholder: 'Ej: Audífonos inalámbricos', disabled: !editable });
    const url = h('input', { id: ids.u, inputmode: 'url', maxlength: 500, placeholder: 'https://… (opcional)', disabled: !editable, autocapitalize: 'none', spellcheck: 'false' });
    const notes = h('textarea', { id: ids.n, maxlength: 200, rows: 2, placeholder: 'Talla, color, modelo… (opcional)', disabled: !editable });
    const counter = h('span', { class: 'counter' });
    const msg = h('p', { class: 'form-msg', role: 'alert' });

    title.value = wish?.title ?? '';
    url.value = wish?.url ?? '';
    notes.value = wish?.notes ?? '';
    const updateCounter = () => (counter.textContent = `${notes.value.length}/200`);
    notes.addEventListener('input', updateCounter);
    updateCounter();

    const preview = h('span', { class: 'url-preview muted small' });
    const updatePreview = () => {
      try {
        const n = normalizeUrl(url.value);
        preview.textContent = n ? `Tienda: ${domainOf(n)}` : '';
      } catch {
        preview.textContent = '';
      }
    };
    url.addEventListener('input', updatePreview);
    updatePreview();

    const saveBtn = h('button', { type: 'submit', class: 'btn' }, wish ? 'Guardar cambios' : 'Guardar deseo');

    const occupied = (p) => wishesOf(owner.id).find((w) => w.position === p);
    const moveBtn = (dir) => {
      const target = pos + dir;
      return h('button', {
        type: 'button', class: 'icon-btn',
        'aria-label': dir < 0 ? 'Subir prioridad' : 'Bajar prioridad',
        disabled: !wish || !editable || target < 1 || target > 3,
        onclick: async () => {
          const other = occupied(target);
          const { error } = other ? await swapWishes(wish.id, other.id) : await moveWishTo(wish.id, target);
          if (error) return toast(errorText(error), 'error');
          await refreshWishes();
          renderEditor(owner);
          toast('Orden actualizado');
        },
      }, dir < 0 ? '↑' : '↓');
    };

    const form = h('form', {
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        msg.textContent = '';
        msg.className = 'form-msg';
        const t = title.value.trim();
        if (!t) {
          msg.textContent = 'Escribe un título para tu deseo.';
          msg.classList.add('error');
          title.focus();
          return;
        }
        let normalized = null;
        try {
          normalized = normalizeUrl(url.value);
        } catch (err) {
          msg.textContent = err.message;
          msg.classList.add('error');
          url.focus();
          return;
        }
        saveBtn.disabled = true;
        saveBtn.textContent = 'Guardando…';
        const { error } = await saveWish({
          id: wish?.id, user_id: owner.id, position: pos, title: t, url: normalized, notes: notes.value.trim() || null,
        });
        if (error) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Reintentar';
          msg.textContent = errorText(error);
          msg.classList.add('error');
          return;
        }
        await refreshWishes();
        toast('¡Deseo guardado!');
        replaceSelf();
      },
    },
      h('div', { class: 'slot-head' },
        h('span', { class: 'ficha-num' }, String(pos)),
        h('h2', {}, `Deseo #${pos}`),
        h('div', { class: 'slot-move' }, moveBtn(-1), moveBtn(1)),
      ),
      h('label', { for: ids.t }, 'Título ', h('span', { class: 'req' }, '*')),
      title,
      h('label', { for: ids.u }, 'Link ', h('span', { class: 'muted small' }, '(opcional)')),
      url,
      preview,
      h('label', { for: ids.n }, 'Notas ', h('span', { class: 'muted small' }, '(talla, color…)')),
      notes,
      counter,
      msg,
      editable
        ? h('div', { class: 'slot-actions' },
          saveBtn,
          wish
            ? h('button', {
              type: 'button', class: 'btn btn-danger-ghost',
              onclick: async () => {
                if (!window.confirm(`¿Eliminar "${wish.title}"?`)) return;
                const { error } = await deleteWish(wish.id);
                if (error) return toast(errorText(error), 'error');
                await refreshWishes();
                toast('Deseo eliminado');
                replaceSelf();
              },
            }, 'Eliminar')
            : h('button', { type: 'button', class: 'btn btn-ghost', onclick: replaceSelf }, 'Cancelar'),
        )
        : null,
    );

    card.classList.remove('slot-empty');
    card.append(form);
    if (!wish) title.focus();
  }
}

// ---------------------------------------------------------------------
// Cuenta: cambio de contraseña
// ---------------------------------------------------------------------
function renderAccount() {
  setTitle('Mi cuenta');
  clear(app);
  const forced = state.me.must_change_password;

  const current = h('input', { id: 'pw-cur', type: 'password', autocomplete: 'current-password', maxlength: 72, required: true });
  const next = h('input', { id: 'pw-new', type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 72, required: true });
  const repeat = h('input', { id: 'pw-rep', type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 72, required: true });
  const meter = h('div', { class: 'meter', 'aria-hidden': 'true' }, h('span'));
  const meterText = h('span', { class: 'muted small' }, 'Mínimo 8 caracteres.');
  const msg = h('p', { class: 'form-msg', role: 'alert' });
  const submit = h('button', { type: 'submit', class: 'btn' }, 'Cambiar contraseña');

  next.addEventListener('input', () => {
    const v = next.value;
    let score = 0;
    if (v.length >= 8) score++;
    if (v.length >= 12) score++;
    if (/[A-Z]/.test(v) && /[a-z]/.test(v)) score++;
    if (/\d/.test(v)) score++;
    if (/[^A-Za-z0-9]/.test(v)) score++;
    const labels = ['Muy débil', 'Débil', 'Regular', 'Buena', 'Fuerte', 'Muy fuerte'];
    meter.dataset.score = String(score);
    meterText.textContent = v.length < 8 ? 'Mínimo 8 caracteres.' : `Seguridad: ${labels[score]}`;
  });

  const form = h('form', {
    class: 'panel form-card', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      msg.textContent = '';
      msg.className = 'form-msg error';
      if (!current.value) { msg.textContent = 'Escribe tu contraseña actual.'; return current.focus(); }
      if (next.value.length < 8) { msg.textContent = 'La nueva contraseña debe tener al menos 8 caracteres.'; return next.focus(); }
      if (next.value !== repeat.value) { msg.textContent = 'Las contraseñas nuevas no coinciden.'; return repeat.focus(); }

      submit.disabled = true;
      submit.textContent = 'Guardando…';
      const r = await changePassword(current.value, next.value);
      submit.disabled = false;
      submit.textContent = 'Cambiar contraseña';

      if (r?.ok) {
        current.value = next.value = repeat.value = '';
        state.me.must_change_password = false;
        toast('¡Contraseña actualizada!');
        if (forced) go('#/');
        else { msg.className = 'form-msg info'; msg.textContent = 'Listo, tu contraseña quedó actualizada.'; }
        return;
      }
      const map = {
        weak: 'La nueva contraseña debe tener al menos 8 caracteres.',
        same: 'La nueva contraseña debe ser distinta a la actual.',
        locked: 'Demasiados intentos. Espera 5 minutos y vuelve a intentar.',
        invalid: r?.remaining
          ? `La contraseña actual no es correcta. Te ${r.remaining === 1 ? 'queda 1 intento' : `quedan ${r.remaining} intentos`}.`
          : 'La contraseña actual no es correcta.',
      };
      msg.textContent = map[r?.error] || 'Ocurrió un error. Intenta nuevamente.';
      current.value = '';
    },
  },
    h('h2', {}, 'Cambiar contraseña'),
    h('label', { for: 'pw-cur' }, forced ? 'Contraseña inicial (la que te dieron)' : 'Contraseña actual'),
    current,
    h('label', { for: 'pw-new' }, 'Nueva contraseña'),
    next,
    meter,
    meterText,
    h('label', { for: 'pw-rep' }, 'Repetir nueva contraseña'),
    repeat,
    msg,
    submit,
  );

  put(
    h('section', { class: 'page-head' },
      h('h1', { class: 'title' }, 'Mi cuenta'),
      h('p', { class: 'lead' }, `${state.me.display_name} · usuario `, h('code', {}, state.me.username)),
    ),
    forced ? h('p', { class: 'notice notice-warn' }, '¡Bienvenido! Por seguridad, cambia la contraseña inicial antes de continuar.') : null,
    form,
    iconPicker(),
    h('section', { class: 'panel form-card' },
      h('h2', {}, 'Sesión'),
      h('p', { class: 'muted' }, 'Si usas un computador compartido, cierra sesión al terminar.'),
      h('button', { type: 'button', class: 'btn btn-ghost', onclick: doLogout }, 'Cerrar sesión'),
    ),
  );
}

function iconPicker() {
  const current = h('span', { class: 'person-icon small', 'aria-hidden': 'true' }, state.me.icon);
  const grid = h('div', { class: 'icon-grid', role: 'radiogroup', 'aria-label': 'Elige tu ícono' });

  for (const icon of ICONS) {
    const btn = h('button', {
      type: 'button', class: 'icon-option', role: 'radio',
      'aria-checked': String(icon === state.me.icon), 'aria-label': `Ícono ${icon}`,
      onclick: async () => {
        if (icon === state.me.icon) return;
        grid.querySelectorAll('button').forEach((b) => (b.disabled = true));
        const r = await setIcon(icon);
        grid.querySelectorAll('button').forEach((b) => (b.disabled = false));
        if (!r?.ok) return toast('No se pudo cambiar el ícono.', 'error');
        state.me.icon = icon;
        current.textContent = icon;
        grid.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
        toast('Ícono actualizado');
      },
    }, icon);
    grid.append(btn);
  }

  return h('section', { class: 'panel form-card' },
    h('div', { class: 'icon-head' }, current, h('h2', {}, 'Mi ícono')),
    h('p', { class: 'muted small' }, 'Así te verá la familia: es el detalle pequeño de tu carta.'),
    grid,
  );
}

// ---------------------------------------------------------------------
// Administración
// ---------------------------------------------------------------------
function renderAdmin() {
  setTitle('Administración');
  clear(app);

  const rows = participants().map((p) => {
    const count = wishesOf(p.id).length;
    const motivo = motivoPorId(motivoDe(p.username));
    const punto = h('span', { class: 'punto-motivo', 'data-motivo': motivo.id, title: `Motivo: ${motivo.nombre}` });
    return h('div', { class: 'admin-row' },
      h('span', { class: 'person-icon small', 'aria-hidden': 'true' }, p.icon),
      h('div', { class: 'admin-info' },
        h('strong', {}, p.display_name),
        h('span', { class: 'muted small' }, p.username),
        punto,
        h('span', { class: 'muted small' }, motivo.nombre),
        h('span', { class: `progress ${count === 3 ? 'complete' : count === 0 ? 'empty' : ''}` },
          count === 3 ? '3/3 completa' : `${count}/3`),
        p.must_change_password ? h('span', { class: 'pill' }, 'Contraseña inicial') : null,
      ),
      h('div', { class: 'admin-actions' },
        h('a', { class: 'btn btn-small', href: `#/editar/${encodeURIComponent(p.username)}` }, 'Editar lista'),
        h('button', {
          type: 'button', class: 'btn btn-small btn-ghost',
          onclick: async () => {
            const pw = window.prompt(`Nueva contraseña temporal para ${p.display_name} (mín. 8 caracteres).\nDeberá cambiarla al ingresar.`);
            if (pw == null) return;
            if (pw.length < 8 || pw.length > 72) return toast('Debe tener al menos 8 caracteres.', 'error');
            const r = await adminResetPassword(p.id, pw);
            if (!r?.ok) return toast('No se pudo restablecer.', 'error');
            p.must_change_password = true;
            toast(`Contraseña de ${p.display_name} restablecida`);
            renderAdmin();
          },
        }, 'Restablecer clave'),
        h('button', {
          type: 'button', class: 'btn btn-small btn-ghost',
          onclick: async () => {
            const r = await adminUnlock(p.id);
            toast(r?.ok ? `${p.display_name} desbloqueado` : 'No se pudo desbloquear.', r?.ok ? 'ok' : 'error');
          },
        }, 'Desbloquear'),
      ),
    );
  });

  const done = participants().filter((p) => wishesOf(p.id).length === 3).length;

  put(
    h('section', { class: 'page-head' },
      h('h1', { class: 'title' }, 'Administración'),
      h('p', { class: 'lead' }, `${done} de ${participants().length} listas completas.`),
    ),
    eventBanner(),
    editNotice(),
    h('div', { class: 'panel admin-list' }, rows),
    h('p', { class: 'muted small center' }, 'Fechas y monto se cambian en Supabase › tabla settings.'),
  );
}

// entrega.js se carga solo al abrir la ruta: si falla, el resto del Buzón sigue funcionando.
async function renderEntrega() {
  setTitle('Modo entrega');
  clear(app);
  let modulo;
  try {
    modulo = await import('./entrega.js');
  } catch (err) {
    console.error(err);
    if (parseRoute().name !== 'entrega') return;
    clear(app);
    put(h('div', { class: 'panel', role: 'alert' },
      h('p', {}, 'No se pudo abrir el Modo entrega.'),
      h('a', { class: 'btn', href: '#/' }, 'Volver a Familia')));
    return;
  }
  if (parseRoute().name !== 'entrega' || !state.session || !state.loaded) return;   // se cambió de vista mientras cargaba
  clear(app);
  modulo.montarEntrega({
    contenedor: app,
    personas: participants(),
    anio: Number(diaEnZona(new Date(state.settings.event_at).getTime()).slice(0, 4)),
    salir: () => go('#/'),
  });
}

function renderNotFound() {
  setTitle('No encontrado');
  clear(app);
  put(h('section', { class: 'panel empty' },
    h('h1', { class: 'title' }, 'Página no encontrada'),
    h('a', { class: 'btn', href: '#/' }, 'Volver al inicio'),
  ));
}

function mostrarAvisoDemo() {
  const a = (texto, href) => { const el = h('a', {}, texto); el.setAttribute('href', href); return el; };
  document.body.prepend(h('p', { class: 'notice notice-demo', id: 'demo-aviso' },
    `Modo demostración: datos inventados en memoria, sin Supabase. Clave de todos: ${api.demoInfo.clave}. Listas: `,
    a('abiertas', '?demo=1'), ' · ', a('cerradas', '?demo=1&estado=cerrada')));
}

async function doLogout() {
  await logout();
  resetState();
  toast('Sesión cerrada. ¡Feliz Navidad!');
  history.replaceState(null, '', DEMO ? location.pathname + location.search : location.pathname);   // la demo conserva ?demo=1
  render();
}

// ---------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------
/** Fondo pintado del login: solo si la pintura existe (lista en motivos.js) y carga; si no, queda el degradado. */
function initFondo() {
  const root = document.documentElement;
  let aplicada = '';
  let temporizador = 0;
  const aplicar = () => {
    const url = urlFondo(window.innerWidth);
    if (!url || url === aplicada) return;
    const img = new Image();
    img.onload = () => {
      aplicada = url;
      const abs = new URL(url, document.baseURI).href;
      const grande = window.innerWidth >= 768;
      // velo suave solo donde hay texto (título y panel) y un poco abajo
      const velo = grande
        ? 'radial-gradient(ellipse 46% 78% at 60% 46%, rgba(8, 11, 24, .76), rgba(8, 11, 24, .5) 58%, rgba(8, 11, 24, 0) 100%)'
        : 'linear-gradient(180deg, rgba(8, 11, 24, .8), rgba(8, 11, 24, .62) 62%, rgba(8, 11, 24, .1))';
      root.style.setProperty('--fondo-capa', `${velo}, url("${abs}")`);
    };
    img.src = url;                                   // si falla, no se aplica nada y se queda el degradado
  };
  aplicar();
  window.addEventListener('resize', () => { clearTimeout(temporizador); temporizador = setTimeout(aplicar, 200); });
}

async function init() {
  if (DEMO) mostrarAvisoDemo();
  initFondo();
  snow = initSnow(document.getElementById('snow'));
  document.getElementById('logout-btn').addEventListener('click', doLogout);

  topbar.addEventListener('click', (e) => {
    const link = e.target.closest('.tabbar a.disabled');
    if (link) {
      e.preventDefault();
      toast('Primero cambia tu contraseña inicial.', 'error');
    }
  });

  state.session = await getSession();

  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'TOKEN_REFRESHED' && session) state.session = session;
    if (event === 'SIGNED_OUT' && state.session) {
      resetState();
      render();
    }
  });

  window.addEventListener('hashchange', render);
  render();
}

async function arrancar() {
  try {
    api = await import(DEMO ? './demo.js' : './api.js');
  } catch (err) {
    console.error(err);
    clear(app);
    app.append(h('div', { class: 'panel', role: 'alert' },
      h('p', {}, 'No se pudo cargar la aplicación. Revisa tu conexión a internet e inténtalo de nuevo.'),
      h('button', { type: 'button', class: 'btn', onclick: () => location.reload() }, 'Reintentar')));
    return;
  }
  ({
    sb, login, logout, getSession, loadAll, loadWishes, saveWish, deleteWish,
    moveWishTo, swapWishes, changePassword, adminResetPassword, adminUnlock, setIcon,
  } = api);
  init();
}

arrancar();
