// Buzón de Navidad · aplicación principal (SPA con rutas por hash, compatible con GitHub Pages)
import {
  sb, login, logout, getSession, loadAll, loadWishes, saveWish, deleteWish,
  moveWishTo, swapWishes, changePassword, adminResetPassword, adminUnlock, setIcon,
} from './api.js';
import {
  h, clear, normalizeUrl, domainOf, fmtCLP, fmtDate, capitalize, mmss, cookie, toast, errorText,
} from '../../js/ui.js';
import { initSnow } from './snow.js';
import { APP_NAME } from '../../js/config.js';
import { ICONS } from './iconos.js';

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
  const volverPortada = h('a', { class: 'volver-portada muted small' }, '← Volver a rodruu');
  volverPortada.setAttribute('href', '../');   // h() solo deja pasar https:// en href; este enlace es interno
  setTitle('Ingresar');
  clear(app);

  const msg = h('p', { class: 'form-msg', role: 'alert' });
  const user = h('input', {
    id: 'login-user', name: 'username', autocomplete: 'username', autocapitalize: 'none',
    spellcheck: 'false', maxlength: 30, required: true, placeholder: 'ej: rodri_navidad',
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
    class: 'card login-card', novalidate: true,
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
    h('div', { class: 'login-head' },
      h('div', { class: 'login-gift', 'aria-hidden': 'true' }, '🎁'),
      h('h1', { class: 'title' }, 'Buzón de Navidad'),
    ),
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
      h('button', { type: 'button', class: 'icon-btn', 'data-snow-toggle': true }, '❄️'),
      h('span', { class: 'muted small' }, '¿Olvidaste tu contraseña? Pídele al administrador que la restablezca.'),
    ),
    volverPortada,
  );

  put(h('section', { class: 'login-wrap' }, form));
  snow?.syncButtons();
  user.focus();
}

// ---------------------------------------------------------------------
// Inicio: familia
// ---------------------------------------------------------------------
function eventBanner() {
  const eventAt = new Date(state.settings.event_at).getTime();
  const countdown = h('strong', { class: 'countdown' });

  addTimer(() => {
    const diff = eventAt - Date.now();
    if (diff <= 0) {
      countdown.textContent = diff > -86400000 ? '¡Hoy es el intercambio!' : '¡Feliz Navidad!';
      return;
    }
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    countdown.textContent = days > 0
      ? `Faltan ${days} ${days === 1 ? 'día' : 'días'} y ${hours} h`
      : `Faltan ${hours} h y ${mins} min`;
  }, 30000);

  const dateText = capitalize(fmtDate(eventAt, { weekday: 'long', day: 'numeric', month: 'long' }));

  return h('section', { class: 'event' },
    h('div', { class: 'event-item' }, h('span', { class: 'event-icon' }, '📅'),
      h('div', {}, h('small', {}, 'Intercambio'), h('strong', {}, dateText))),
    h('div', { class: 'event-item' }, h('span', { class: 'event-icon' }, '💰'),
      h('div', {}, h('small', {}, 'Monto mínimo'), h('strong', {}, fmtCLP(state.settings.min_amount)))),
    h('div', { class: 'event-item' }, h('span', { class: 'event-icon' }, '⏳'),
      h('div', {}, h('small', {}, 'Cuenta regresiva'), countdown)),
  );
}

function editNotice() {
  if (isLocked()) {
    return h('p', { class: 'notice notice-locked' }, 'Las listas ya están cerradas. ¡A comprar regalos!');
  }
  return h('p', { class: 'notice' }, `Puedes editar tu lista hasta el ${lastEditableDay()}.`);
}

function renderHome() {
  setTitle('Familia');
  clear(app);

  const people = participants();
  const done = people.filter((p) => wishesOf(p.id).length === 3).length;

  const cards = people.map((p) => {
    const count = wishesOf(p.id).length;
    const isMe = p.id === state.me.id;
    return h('a', { class: `person${isMe ? ' person-me' : ''}`, href: `#/persona/${encodeURIComponent(p.username)}` },
      isMe ? h('span', { class: 'tag' }, 'Tú') : null,
      h('span', { class: 'person-icon', 'aria-hidden': 'true' }, p.icon),
      h('span', { class: 'person-name' }, p.display_name),
      h('span', { class: `progress ${count === 3 ? 'complete' : count === 0 ? 'empty' : ''}` },
        count === 3 ? 'Lista completa' : `${count}/3 deseos`),
    );
  });

  put(
    h('section', { class: 'page-head' },
      h('h1', { class: 'title' }, `¡Hola, ${state.me.display_name}!`),
      h('p', { class: 'lead' }, 'Elige a una persona para ver su lista de deseos.'),
    ),
    eventBanner(),
    editNotice(),
    h('div', { class: 'section-row' },
      h('h2', {}, 'La familia'),
      h('span', { class: 'muted small' }, `${done} de ${people.length} listas completas`),
    ),
    h('div', { class: 'people' }, cards),
  );
}

// ---------------------------------------------------------------------
// Lista de una persona (solo lectura)
// ---------------------------------------------------------------------
function wishCard(w) {
  const domain = w.url ? domainOf(w.url) : '';
  return h('article', { class: 'wish' },
    h('span', { class: 'wish-num', 'aria-label': `Prioridad ${w.position}` }, String(w.position)),
    h('div', { class: 'wish-body' },
      h('h3', {}, w.title),
      w.notes ? h('p', { class: 'wish-notes' }, w.notes) : null,
      w.url && domain
        ? h('a', { class: 'btn btn-small btn-link', href: w.url, target: '_blank', rel: 'noopener noreferrer nofollow' },
          `Ver en ${domain} ↗`)
        : null,
    ),
  );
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
    h('section', { class: 'person-head' },
      h('span', { class: 'person-icon big', 'aria-hidden': 'true' }, person.icon),
      h('div', {},
        h('h1', { class: 'title' }, isMe ? 'Mi lista de deseos' : `Deseos de ${person.display_name}`),
        h('p', { class: 'muted' }, 'Ordenados por prioridad: el 1 es el que más quiere.'),
      ),
    ),
    list.length
      ? h('div', { class: 'wishes' }, list.map(wishCard))
      : h('div', { class: 'card empty' },
        h('p', {}, isMe ? 'Aún no agregas deseos.' : `${person.display_name} aún no agrega deseos.`)),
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
    h('section', { class: 'page-head' },
      h('h1', { class: 'title' }, isMe ? 'Mi lista de deseos' : `Lista de ${owner.display_name}`),
      h('p', { class: 'lead' }, 'Hasta 3 deseos. El #1 es tu favorito. Usa ↑ ↓ para cambiar el orden.'),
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
  const card = h('section', { class: `card slot${wish ? '' : ' slot-empty'}`, 'aria-label': `Deseo número ${pos}` });

  const replaceSelf = () => card.replaceWith(slotForm(owner, pos, canEdit(owner)));

  // Espacio vacío: botón para agregar
  if (!wish && editable && !card.dataset.open) {
    card.append(
      h('div', { class: 'slot-head' }, h('span', { class: 'wish-num' }, String(pos)), h('h2', {}, `Deseo #${pos}`)),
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
      h('div', { class: 'slot-head' }, h('span', { class: 'wish-num' }, String(pos)), h('h2', {}, `Deseo #${pos}`)),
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
        h('span', { class: 'wish-num' }, String(pos)),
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
    class: 'card form-card', novalidate: true,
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
        weak: 'La nueva contraseña debe tener entre 8 y 72 caracteres.',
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
    h('section', { class: 'card form-card' },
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

  return h('section', { class: 'card form-card' },
    h('div', { class: 'icon-head' }, current, h('h2', {}, 'Mi ícono')),
    h('p', { class: 'muted small' }, 'Así te verá la familia en la lista.'),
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
    return h('div', { class: 'admin-row' },
      h('span', { class: 'person-icon small', 'aria-hidden': 'true' }, p.icon),
      h('div', { class: 'admin-info' },
        h('strong', {}, p.display_name),
        h('span', { class: 'muted small' }, p.username),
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
            if (pw.length < 8 || pw.length > 72) return toast('Debe tener entre 8 y 72 caracteres.', 'error');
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
    h('div', { class: 'card admin-list' }, rows),
    h('p', { class: 'muted small center' }, 'Fechas y monto se cambian en Supabase › tabla settings.'),
  );
}

function renderNotFound() {
  setTitle('No encontrado');
  clear(app);
  put(h('section', { class: 'card empty' },
    h('h1', { class: 'title' }, 'Página no encontrada'),
    h('a', { class: 'btn', href: '#/' }, 'Volver al inicio'),
  ));
}

async function doLogout() {
  await logout();
  resetState();
  toast('Sesión cerrada. ¡Feliz Navidad!');
  history.replaceState(null, '', location.pathname);
  render();
}

// ---------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------
async function init() {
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

init();
