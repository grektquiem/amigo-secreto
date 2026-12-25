// Modo entrega del Buzón de Navidad: pantalla para la tele durante la entrega de regalos.
// NO sabe ni muestra quién le regala a quién: solo elige al azar quién recibe su regalo ahora y lo marca como entregado.
//  - Estado (entregados y saltados) solo en localStorage de este aparato, clave buzon-entrega-<año>. Sin red ni Supabase.
//  - Cuenta regresiva 3-2-1, carrusel (copiado y adaptado de amigos/js/carrusel.js, que no se importa ni se toca),
//    banner a pantalla completa y pantalla final con nieve dorada (adaptada de amigos/js/confeti.js).
//  - Todo el texto entra como texto (nunca innerHTML) y los estilos dinámicos usan CSSOM (CSP sin unsafe-inline).
//  - Nada queda corriendo al salir de la ruta: cada temporizador, animación y carrusel se cancela en destruir().
import { h, clear, prefs } from '../../js/ui.js';
import { crearCarta, activarEfecto, precargarCartas } from './carta.js';
import { motivoDe, urlBanner } from './motivos.js';

export const CLAVE_PREFIJO = 'buzon-entrega-';
export const CUENTA_MS = 800;               // duración de cada número de la cuenta regresiva
export const BLOQUEO_TOQUE_MS = 600;       // tras volver a la colección, «Siguiente turno» ignora clics y Enter este tiempo (doble toque)
export const PAUSA_ATERRIZAJE_MS = 900;     // la carta elegida queda bajo el foco antes de pasar al banner

// ---------------------------------------------------------------------------------------------------------------------
// Lógica pura (se prueba sin DOM)
// ---------------------------------------------------------------------------------------------------------------------

/** Entero uniforme en [0, n) con crypto.getRandomValues, sin sesgo de módulo (rechaza lo que sobra del rango de 32 bits). */
export function enteroAleatorio(n, cripto = globalThis.crypto) {
  if (!Number.isInteger(n) || n < 1 || n > 2 ** 32) throw new RangeError('n fuera de rango');
  if (n === 1) return 0;
  const buf = new Uint32Array(1);
  const limite = Math.floor(2 ** 32 / n) * n;          // múltiplo de n más grande que cabe en 32 bits
  do cripto.getRandomValues(buf); while (buf[0] >= limite);
  return buf[0] % n;
}

/**
 * Quiénes pueden salir ahora: los que no recibieron y no están saltados. Los saltados solo entran de nuevo al montón
 * cuando ya no queda nadie más pendiente. [] si todos recibieron.
 */
export function candidatos(ids, entregados, saltados) {
  const pendientes = ids.filter((id) => !entregados.has(id));
  const normales = pendientes.filter((id) => !saltados.has(id));
  return normales.length ? normales : pendientes;
}

export const claveEstado = (anio) => `${CLAVE_PREFIJO}${anio}`;

/** Lee el estado guardado (solo ids que siguen siendo participantes). Nunca lanza. */
export function leerEstado(anio, ids) {
  const vacio = { entregados: new Set(), saltados: new Set() };
  try {
    const bruto = prefs.get(claveEstado(anio));
    if (!bruto) return vacio;
    const dato = JSON.parse(bruto);
    const validos = new Set(ids);
    const lista = (v) => (Array.isArray(v) ? v.filter((id) => typeof id === 'string' && validos.has(id)) : []);
    const entregados = new Set(lista(dato && dato.entregados));
    const saltados = new Set(lista(dato && dato.saltados).filter((id) => !entregados.has(id)));
    return { entregados, saltados };
  } catch { return vacio; }
}

export function guardarEstado(anio, { entregados, saltados }) {
  prefs.set(claveEstado(anio), JSON.stringify({ entregados: [...entregados], saltados: [...saltados] }));
}

// ---------------------------------------------------------------------------------------------------------------------
// Carrusel (copia adaptada de amigos/js/carrusel.js)
// Modelo: la tira es periódica (participante i, i+n, i+2n... en el mismo orden). `s` es la coordenada de la tira que está
// bajo el centro; la ranura k ocupa [k·paso, (k+1)·paso). Solo se dibujan n + 2·b ranuras y se desplaza módulo n·paso.
// ---------------------------------------------------------------------------------------------------------------------
export const DURACION_MS = 4500;            // duración total del recorrido
export const DURACION_MAXIMA_MS = 5000;
export const CARTAS_PASADAS = 42;           // cuántas cartas pasan, aproximadamente, antes de frenar
export const HUECO_PX = 14;                 // espacio entre cartas

const mod = (a, m) => ((a % m) + m) % m;
const acotar = (v, min, max) => Math.min(max, Math.max(min, v));

/** Frenado gradual: arranca rapidísimo y desacelera hasta cero justo al final. */
export const easeOutQuart = (t) => 1 - (1 - acotar(t, 0, 1)) ** 4;
export const duracionEfectiva = () => Math.min(DURACION_MS, DURACION_MAXIMA_MS);
export const vueltasPara = (n) => Math.max(2, Math.ceil(CARTAS_PASADAS / n));
export const posicionInicial = (paso) => paso * 0.5;

/** Coordenada final: la ranura (vueltas·n + indice) centrada, exactamente bajo el foco. */
export function posicionFinal(n, indice, paso, { vueltas = vueltasPara(n) } = {}) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('El carrusel necesita al menos 1 participante');
  if (!Number.isInteger(indice) || indice < 0 || indice >= n) throw new RangeError('Índice fuera de rango');
  if (!(paso > 0)) throw new RangeError('El paso debe ser positivo');
  return (vueltas * n + indice + 0.5) * paso;
}

export const posicionEnTiempo = (ms, ini, fin, duracion) => (ms >= duracion ? fin : ini + (fin - ini) * easeOutQuart(ms / duracion));
export const ranuraCentrada = (s, n, paso) => Math.floor(mod(s, n * paso) / paso);
export const participanteDeRanura = (k, n) => mod(k, n);

/** Medidas según el espacio: carta grande para la tele (limitada por el alto), paso y ranuras extra a cada lado. */
export function geometria(ancho, alto, n) {
  const carta = Math.round(acotar(Math.min(ancho * 0.4, (alto - 56) / 1.64), 100, 420));   // la tira mide carta·1,4·1,16 + 56 px de alto
  const paso = carta + HUECO_PX;
  const b = Math.ceil(ancho / 2 / paso) + 2;
  return { carta, paso, b, periodo: n * paso };
}

/**
 * Monta el carrusel dentro de `contenedor` (ya en el documento) y lo hace correr hasta `indice`.
 * Devuelve { promesa, cancelar, quitar }. La promesa vale true al detenerse y false si se cancela.
 */
export function correrCarrusel({ contenedor, items, indice }) {
  const n = items.length;
  const vista = contenedor.clientWidth || 360;
  const altoVista = contenedor.clientHeight || 600;
  const { carta, paso, b, periodo } = geometria(vista, altoVista, n);
  const duracion = duracionEfectiva();
  const ini = posicionInicial(paso);
  const fin = posicionFinal(n, indice, paso);

  const caja = h('div', { class: 'carrusel' });
  caja.style.setProperty('--cw', `${carta}px`);
  caja.style.setProperty('--paso', `${paso}px`);
  const foco = h('div', { class: 'carrusel-foco', 'aria-hidden': 'true' });
  const pista = h('div', { class: 'carrusel-pista', 'aria-hidden': 'true' });

  const ranuras = [];
  for (let k = -b; k < n + b; k++) {
    const ranura = h('div', { class: 'carrusel-ranura' });
    ranura.style.setProperty('--x', `${k * paso}px`);
    const el = crearCarta(items[participanteDeRanura(k, n)], { tam: 'md' });
    ranura.append(el);
    pista.append(ranura);
    ranuras.push({ k, ranura, el });
  }
  caja.append(foco, pista);
  contenedor.append(caja);

  let cancelado = false;
  let rafId = 0;

  const dibujar = (s) => {
    const m = mod(s, periodo);
    pista.style.transform = `translate3d(${(vista / 2 - m).toFixed(2)}px, 0, 0)`;
    for (const r of ranuras) {                                   // la carta más cercana al foco crece un poco
      const d = Math.abs(r.k * paso + paso / 2 - m) / paso;
      r.el.style.setProperty('--zoom', (1 + 0.16 * Math.max(0, 1 - d)).toFixed(3));
    }
  };
  dibujar(ini);

  const promesa = new Promise((resolve) => {
    const inicio = performance.now();
    const cuadro = (ahora) => {
      if (cancelado) { resolve(false); return; }
      const ms = ahora - inicio;
      dibujar(posicionEnTiempo(ms, ini, fin, duracion));
      if (ms >= duracion) {
        const k = ranuraCentrada(fin, n, paso);
        caja.classList.add('aterrizada');
        const centrada = ranuras.find((r) => r.k === k);
        if (centrada) centrada.ranura.classList.add('ganadora');
        rafId = 0;
        resolve(true);
        return;
      }
      rafId = requestAnimationFrame(cuadro);
    };
    rafId = requestAnimationFrame(cuadro);
  });

  return {
    promesa,
    cancelar: () => { cancelado = true; if (rafId) cancelAnimationFrame(rafId); rafId = 0; },
    quitar: () => caja.remove(),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Nieve dorada de la pantalla final (adaptada de amigos/js/confeti.js): copos suaves que caen sin parar hasta cancelar().
// Con prefers-reduced-motion no hace nada.
// ---------------------------------------------------------------------------------------------------------------------
const reducido = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function nieveDorada(contenedor) {
  if (reducido()) return { cancelar: () => {} };
  const canvas = h('canvas', { class: 'entrega-nieve', 'aria-hidden': 'true' });
  contenedor.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const colores = ['#f0cf8e', '#e2b665', '#fff0c2', '#f3d27a'];
  let W = 0;
  let H = 0;
  let copos = [];
  let rafId = 0;
  let activo = true;

  const copo = (enCualquierLugar) => ({
    x: Math.random() * W,
    y: enCualquierLugar ? Math.random() * H : -10,
    r: 1 + Math.random() * 2.6,
    v: 0.35 + Math.random() * 0.8,
    fase: Math.random() * Math.PI * 2,
    alfa: 0.35 + Math.random() * 0.5,
    color: colores[Math.floor(Math.random() * colores.length)],
  });
  const medir = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = contenedor.clientWidth || window.innerWidth;
    H = contenedor.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    copos = Array.from({ length: Math.round(Math.min(90, (W * H) / 16000)) }, () => copo(true));
  };
  medir();
  window.addEventListener('resize', medir);

  const cuadro = () => {
    if (!activo) return;
    ctx.clearRect(0, 0, W, H);
    for (const c of copos) {
      c.y += c.v;
      c.fase += 0.012;
      c.x += Math.sin(c.fase) * 0.35;
      if (c.y > H + 10) Object.assign(c, copo(false));
      ctx.globalAlpha = c.alfa;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    rafId = requestAnimationFrame(cuadro);
  };
  rafId = requestAnimationFrame(cuadro);

  return {
    cancelar: () => {
      activo = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      window.removeEventListener('resize', medir);
      canvas.remove();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Pantalla
// ---------------------------------------------------------------------------------------------------------------------
let instanciaActual = null;

/**
 * Monta el Modo entrega dentro de `contenedor` (el <main>, ya vacío).
 *   personas: los participantes ({ id, username, display_name, icon }); anio: año del evento; salir(): vuelve a Familia.
 * Devuelve destruir(). Se destruye solo si la vista sale del documento o cambia el hash.
 */
export function montarEntrega({ contenedor, personas, anio, salir }) {
  if (instanciaActual) instanciaActual();                       // nunca dos a la vez

  const total = personas.length;
  const ids = personas.map((p) => p.id);
  const porId = new Map(personas.map((p) => [p.id, p]));
  const estado = leerEstado(anio, ids);
  const guardar = () => guardarEstado(anio, estado);

  let destruido = false;
  let ficha = 0;                                                // se incrementa al cancelar un turno: invalida lo asíncrono
  let enTurno = false;
  let vistaActual = null;                                       // { nodo, limpiar }
  let dialogo = null;                                           // { nodo, cerrar }
  let primeraVez = true;
  let bloqueadoHasta = 0;                                       // performance.now() hasta el que «Siguiente turno» no responde
  const esperas = new Map();                                    // id de setTimeout -> resolver

  // Región aria-live: ahí se anuncia el nombre elegido
  const aviso = h('p', { class: 'entrega-aviso', role: 'status', 'aria-live': 'polite' });
  const raiz = h('section', { class: 'entrega', 'aria-label': 'Modo entrega' }, aviso);
  const anunciar = (texto) => { aviso.textContent = ''; aviso.textContent = texto; };

  // ---- Temporizadores con cancelación ----
  const esperar = (ms) => new Promise((resolver) => {
    const id = setTimeout(() => { esperas.delete(id); resolver(true); }, ms);
    esperas.set(id, resolver);
  });
  const cancelarEsperas = () => {
    for (const [id, resolver] of esperas) { clearTimeout(id); resolver(false); }
    esperas.clear();
  };

  // ---- Vistas ----
  function mostrar(nodo, limpiar = null) {
    quitarVista();
    vistaActual = { nodo, limpiar };
    raiz.append(nodo);
  }
  function quitarVista() {
    if (!vistaActual) return;
    try { if (vistaActual.limpiar) vistaActual.limpiar(); } catch { /* nada que limpiar */ }
    vistaActual.nodo.remove();
    vistaActual = null;
  }

  const botonesAccion = (...botones) => h('div', { class: 'entrega-acciones' }, botones);
  const boton = (texto, clase, alClic, props = {}) => h('button', { type: 'button', class: clase, onclick: alClic, ...props }, texto);

  function grilla(conSellos) {
    const items = personas.map((p, i) => {
      const entregada = conSellos && estado.entregados.has(p.id);
      const pendiente = conSellos && !entregada && estado.saltados.has(p.id);
      const li = h('li', { class: `${entregada ? 'entregada' : ''}${pendiente ? ' para-despues' : ''}`.trim() },
        crearCarta(p, { deseos: null, tam: 'md' }),
        entregada ? h('span', { class: 'entrega-sello' }, 'Entregado') : null,
        pendiente ? h('span', { class: 'entrega-despues' }, 'Para después') : null);
      li.style.setProperty('--i', String(i));
      return li;
    });
    return h('ul', { class: `entrega-grid${primeraVez ? ' entra-anim' : ''}` }, items);
  }

  function pintarColeccion() {
    if (destruido) return;
    bloqueadoHasta = performance.now() + BLOQUEO_TOQUE_MS;
    const hechos = estado.entregados.size;
    const quedan = candidatos(ids, estado.entregados, estado.saltados).length;
    const siguiente = boton('Siguiente turno', 'btn entrega-btn-grande', iniciarTurno, quedan ? {} : { disabled: true });
    const nodo = h('div', { class: 'entrega-capa entrega-col' },
      h('header', { class: 'entrega-cab' },
        h('h1', {}, 'Modo entrega'),
        h('p', { class: 'entrega-cont' }, `${hechos} de ${total} entregados`)),
      grilla(true),
      botonesAccion(
        siguiente,
        boton('Reiniciar ronda', 'btn btn-ghost entrega-btn', pedirReinicio),
        boton('Salir', 'btn btn-ghost entrega-btn', salir),
      ));
    mostrar(nodo);
    primeraVez = false;
    if (quedan) queueMicrotask(() => { if (!destruido && siguiente.isConnected) siguiente.focus({ preventScroll: true }); });   // después del app.focus() del router
  }

  function pintarFinal() {
    if (destruido) return;
    const volver = boton('Volver a la colección', 'btn entrega-btn-grande', pintarColeccion);
    const nodo = h('div', { class: 'entrega-capa entrega-final' },
      h('div', { class: 'entrega-final-cuerpo' },
        h('h1', { class: 'entrega-feliz' }, '¡Feliz Navidad, familia!'),
        grilla(false),
        botonesAccion(volver, boton('Reiniciar ronda', 'btn btn-ghost entrega-btn', pedirReinicio))));
    const nieve = nieveDorada(nodo);
    mostrar(nodo, nieve.cancelar);
    anunciar('¡Feliz Navidad, familia! Ya se entregaron todos los regalos.');
    queueMicrotask(() => { if (!destruido && volver.isConnected) volver.focus({ preventScroll: true }); });
  }

  // ---- Reiniciar (con confirmación) ----
  function pedirReinicio() {
    if (dialogo || destruido) return;
    const previo = document.activeElement;
    const cancelar = boton('Cancelar', 'btn btn-ghost entrega-btn', () => cerrarDialogo(true));
    const confirmar = boton('Sí, reiniciar', 'btn btn-danger-ghost entrega-btn', () => {
      cerrarDialogo(false);
      estado.entregados.clear();
      estado.saltados.clear();
      guardar();
      pintarColeccion();
    });
    const nodo = h('div', { class: 'entrega-confirmar' },
      h('div', { class: 'entrega-confirmar-caja', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'entrega-conf-t', 'aria-describedby': 'entrega-conf-d' },
        h('h2', { id: 'entrega-conf-t' }, '¿Reiniciar la ronda?'),
        h('p', { id: 'entrega-conf-d' }, 'Se borra quién ya recibió su regalo y empieza de cero. No se puede deshacer.'),
        botonesAccion(confirmar, cancelar)));
    raiz.append(nodo);
    dialogo = { nodo, previo };
    cancelar.focus();
  }
  function cerrarDialogo(devolverFoco = true) {
    if (!dialogo) return;
    const { nodo, previo } = dialogo;
    dialogo = null;
    nodo.remove();
    if (devolverFoco && previo && previo.isConnected) previo.focus({ preventScroll: true });
  }

  // ---- Turno ----
  function cancelarTurno() {
    ficha += 1;
    enTurno = false;
    cancelarEsperas();
  }

  async function iniciarTurno() {
    if (enTurno || destruido || performance.now() < bloqueadoHasta) return;
    const pendientes = candidatos(ids, estado.entregados, estado.saltados);
    if (!pendientes.length) { pintarFinal(); return; }
    enTurno = true;
    const mia = ++ficha;
    const vivo = () => !destruido && ficha === mia;

    const elegida = porId.get(pendientes[enteroAleatorio(pendientes.length)]);
    precargarBanner(elegida);
    const sinMovimiento = reducido();

    if (!sinMovimiento) {
      if (!await cuentaRegresiva(vivo)) return;
      if (pendientes.length > 1) {
        const grupo = pendientes.map((id) => porId.get(id));
        if (!await carrusel(vivo, grupo, grupo.indexOf(elegida))) return;
      }
    }
    if (!vivo()) return;
    pintarBanner(elegida);
  }

  function precargarBanner(persona) {
    const url = urlBanner(motivoDe(persona.username));
    if (url) { const im = new Image(); im.decoding = 'async'; im.src = url; }
  }

  async function cuentaRegresiva(vivo) {
    const numero = h('span', { class: 'entrega-numero', 'aria-hidden': 'true' }, '3');
    const nodo = h('div', { class: 'entrega-capa entrega-escena entrega-cuenta' },
      h('p', { class: 'entrega-rotulo', 'aria-hidden': 'true' }, 'Siguiente turno'), numero);
    mostrar(nodo);
    for (const n of [3, 2, 1]) {
      if (!vivo()) return false;
      numero.textContent = String(n);
      numero.classList.remove('pulso');
      void numero.offsetWidth;                                  // reinicia la animación del pulso
      numero.classList.add('pulso');
      if (!await esperar(CUENTA_MS)) return false;
    }
    return vivo();
  }

  async function carrusel(vivo, grupo, indice) {
    const zona = h('div', { class: 'entrega-zona' });
    const nodo = h('div', { class: 'entrega-capa entrega-escena entrega-giro' },
      h('p', { class: 'entrega-rotulo', 'aria-hidden': 'true' }, 'Eligiendo…'), zona);
    mostrar(nodo);
    const carrera = correrCarrusel({ contenedor: zona, items: grupo, indice });
    if (vistaActual) vistaActual.limpiar = carrera.cancelar;     // salir o cancelar detiene el requestAnimationFrame
    if (!await carrera.promesa) return false;
    if (!vivo()) return false;
    return await esperar(PAUSA_ATERRIZAJE_MS) && vivo();
  }

  function pintarBanner(persona) {
    const motivo = motivoDe(persona.username);
    const url = urlBanner(motivo);
    const nodo = h('div', { class: `banner-tema entrega-banner${url ? ' con-imagen' : ''}`, 'data-motivo': motivo });
    if (url) {
      const img = h('img', { class: 'banner-foto', alt: '', decoding: 'async', draggable: 'false' });
      img.addEventListener('load', () => img.classList.add('lista'), { once: true });
      img.addEventListener('error', () => { img.remove(); nodo.classList.remove('con-imagen'); }, { once: true });   // respaldo: degradado
      img.src = url;
      nodo.append(img);
      if (img.complete && img.naturalWidth > 0) img.classList.add('lista');
    }
    const carta = crearCarta(persona, { deseos: null, tam: 'lg' });
    const limpiarEfecto = activarEfecto(carta);
    const turno = h('h1', { class: 'entrega-turno' });
    turno.textContent = `Turno de ${persona.display_name}`;
    const entregado = boton('Entregado', 'btn entrega-btn-grande', () => cerrarTurno(persona, true));
    const saltar = boton('Saltar', 'btn btn-ghost entrega-btn', () => cerrarTurno(persona, false));
    nodo.append(h('div', { class: 'entrega-contenido' },
      turno,
      h('div', { class: 'entrega-carta-grande' }, carta),
      botonesAccion(entregado, saltar)));
    mostrar(nodo, limpiarEfecto);
    anunciar(`Turno de ${persona.display_name}`);
    entregado.focus({ preventScroll: true });
  }

  function cerrarTurno(persona, recibio) {
    if (destruido) return;
    cancelarTurno();
    if (recibio) { estado.entregados.add(persona.id); estado.saltados.delete(persona.id); } else { estado.saltados.add(persona.id); }
    guardar();
    if (estado.entregados.size >= total && total > 0) pintarFinal(); else pintarColeccion();
  }

  // ---- Teclado: Escape cancela la cuenta o el carrusel (nadie queda marcado) o cierra la confirmación ----
  const alTeclado = (ev) => {
    if (destruido) return;
    if (dialogo) {
      if (ev.key === 'Escape') { ev.preventDefault(); cerrarDialogo(); return; }
      if (ev.key === 'Tab') {                                   // el foco no sale del cuadro
        const bs = [...dialogo.nodo.querySelectorAll('button')];
        const i = bs.indexOf(document.activeElement);
        const sig = bs[(i + (ev.shiftKey ? -1 : 1) + bs.length) % bs.length];
        ev.preventDefault();
        sig.focus();
      }
      return;
    }
    if (ev.key === 'Escape' && enTurno && vistaActual && vistaActual.nodo.classList.contains('entrega-escena')) {
      ev.preventDefault();
      cancelarTurno();
      pintarColeccion();
    }
  };
  document.addEventListener('keydown', alTeclado);

  // ---- Destrucción: al salir de la ruta no queda nada corriendo ----
  function destruir() {
    if (destruido) return;
    destruido = true;
    ficha += 1;
    enTurno = false;
    cancelarEsperas();
    quitarVista();
    if (dialogo) { dialogo.nodo.remove(); dialogo = null; }
    document.removeEventListener('keydown', alTeclado);
    window.removeEventListener('hashchange', alHash);
    observador.disconnect();
    document.body.classList.remove('en-entrega');
    raiz.remove();
    if (instanciaActual === destruir) instanciaActual = null;
  }
  const alHash = () => destruir();
  const observador = new MutationObserver(() => { if (!raiz.isConnected) destruir(); });

  contenedor.append(raiz);
  document.body.classList.add('en-entrega');
  window.addEventListener('hashchange', alHash);
  observador.observe(contenedor, { childList: true });
  instanciaActual = destruir;

  precargarCartas(personas);
  if (total > 0 && estado.entregados.size >= total) pintarFinal(); else pintarColeccion();
  return destruir;
}
