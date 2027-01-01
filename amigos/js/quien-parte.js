// «¿Quién parte?»: elige al azar quién inicia la entrega de regalos (pensada para la tele).
// El sorteo es un ciclo único, así que basta con elegir a quien parte. No lee asignaciones ni guarda nada:
// quién ya salió se recuerda solo en memoria, mientras dure la visita a la pantalla.
import { h } from '../../js/ui.js';
import { correrCarrusel } from './carrusel.js';
import { crearCarta, activarEfecto } from './carta.js';
import { lanzarConfeti } from './confeti.js';
import { crearBanner } from './dibujos.js';
import { usaCartaIlustrada, urlCarta } from './temas.js';
import * as sonido from './sonido.js';

const PASO_CUENTA_MS = 800;
const PAUSA_GANADORA_MS = 700;
const BLOQUEO_TOQUES_MS = 600;

/** Entero uniforme en [0, n) con crypto: descarta el tramo final para no tener sesgo de módulo. */
export function elegirIndice(n) {
  const limite = Math.floor(0x100000000 / n) * n;
  const caja = new Uint32Array(1);
  do { crypto.getRandomValues(caja); } while (caja[0] >= limite);
  return caja[0] % n;
}

/**
 * Mazo de índices [0, n) sin repetición: nadie vuelve a salir hasta que salieron todos.
 * elegir() solo mira; marcar(i) lo da por salido (así un giro cancelado no cuenta); sacar() hace ambas.
 * Al agotarse se baraja de nuevo, sin repetir al último que salió.
 */
export function crearMazo(n, aleatorio = elegirIndice) {
  const salidos = new Set();
  let ultimo = -1;
  const elegir = () => {
    const todos = Array.from({ length: n }, (_, i) => i);
    let libres = todos.filter((i) => !salidos.has(i));
    if (!libres.length) libres = todos.filter((i) => n < 2 || i !== ultimo);
    return libres[aleatorio(libres.length)];
  };
  const marcar = (i) => {
    if (salidos.size >= n) salidos.clear();
    salidos.add(i);
    ultimo = i;
  };
  const sacar = () => {
    const i = elegir();
    marcar(i);
    return i;
  };
  return { elegir, marcar, sacar };
}

/**
 * Pinta la pantalla. participantes: [{ perfil, fotoUrl }]. fijarVista pone el nodo en la página.
 * vivo() deja de ser verdadero al cambiar de vista; alLimpiar(fn) registra lo que se corta al salir.
 */
export function montarQuienParte({ participantes, fijarVista, alLimpiar, vivo, reducido }) {
  const esperas = new Map();                                   // id de setTimeout -> resolve
  let cerrado = false;
  let ocupado = false;
  let bloqueadoHasta = 0;
  let carrera = null;
  let confeti = null;
  let soltarCarta = null;
  let resultado = [];                                          // nodos del último resultado
  const mazo = crearMazo(participantes.length);                // se pierde al salir de la pantalla

  const activo = () => !cerrado && vivo();
  // Vale false si se salió de la pantalla mientras esperaba.
  const dormir = (ms) => new Promise((resolve) => {
    const id = setTimeout(() => { esperas.delete(id); resolve(activo()); }, ms);
    esperas.set(id, resolve);
  });
  const volver = () => { if (performance.now() >= bloqueadoHasta) location.hash = '#/'; };
  const botonVolver = () => h('button', { type: 'button', class: 'btn btn-ghost big', onclick: volver }, 'Volver');

  const escena = h('section', { class: 'qp' }, h('div', { class: 'sorteo-fondo', 'aria-hidden': 'true' }));

  if (participantes.length < 2) {
    escena.append(
      h('h1', {}, '¿Quién parte?'),
      h('p', { class: 'qp-lema' }, 'Se necesitan al menos 2 participantes para saber quién parte.'),
      botonVolver());
    fijarVista(escena);
    return;
  }

  const girarBtn = h('button', { type: 'button', class: 'btn big qp-girar', onclick: () => girar() }, 'Girar');
  const aviso = h('p', { class: 'error', role: 'alert' });
  const intro = h('div', { class: 'qp-intro' },
    h('h1', {}, '¿Quién parte?'),
    h('p', { class: 'qp-lema' }, 'Empiece quien empiece, la ronda pasa por todos.'),
    girarBtn, aviso);
  const estado = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  escena.append(intro, estado);

  function quitarResultado() {
    confeti?.cancelar();
    confeti = null;
    soltarCarta?.();
    soltarCarta = null;
    resultado.forEach((n) => n.remove());
    resultado = [];
  }

  alLimpiar(() => {
    cerrado = true;
    for (const [id, resolve] of esperas) { clearTimeout(id); resolve(false); }
    esperas.clear();
    carrera?.cancelar();
    quitarResultado();
    document.body.classList.remove('qp-en-juego');
  });

  // Espera (con tope) las miniaturas para que las cartas no pasen en blanco.
  const cargarMiniaturas = () => {
    const urls = new Set(participantes
      .filter((it) => !it.fotoUrl && usaCartaIlustrada(it.perfil))
      .map((it) => urlCarta(it.perfil.tema, true)));
    const tareas = [...urls].map((u) => new Promise((resolve) => {
      const img = new Image();
      img.onload = img.onerror = () => resolve();
      img.src = u;
    }));
    return Promise.race([Promise.all(tareas), dormir(1500)]);
  };

  // Si algo falla a mitad, la capa no puede quedar tapando la pantalla: se vuelve a la entrada.
  async function girar() {
    if (ocupado || !activo() || performance.now() < bloqueadoHasta) return;
    ocupado = true;
    try {
      await ronda();
    } catch (e) {
      if (!activo()) return;
      console.warn(e);
      carrera?.cancelar();
      quitarResultado();
      document.body.classList.remove('qp-en-juego');
      intro.hidden = false;
      estado.textContent = '';
      aviso.textContent = 'No se pudo girar. Intenta de nuevo.';
      girarBtn.focus({ preventScroll: true });
    } finally {
      ocupado = false;
    }
  }

  async function ronda() {
    quitarResultado();
    aviso.textContent = '';
    intro.hidden = true;
    estado.textContent = '';
    document.body.classList.add('qp-en-juego');
    const indice = mazo.elegir();
    if (reducido()) { mostrar(indice, false); return; }   // sin cuenta ni carrusel

    const escenario = h('div', { class: 'qp-escenario' });
    escena.append(escenario);
    resultado.push(escenario);
    const miniaturas = cargarMiniaturas();
    estado.textContent = 'Tres, dos, uno…';
    for (const n of [3, 2, 1]) {
      escenario.replaceChildren(h('span', { class: 'qp-numero', 'aria-hidden': 'true' }, String(n)));
      if (!await dormir(PASO_CUENTA_MS)) return;
    }
    await miniaturas;
    if (!activo()) return;

    const envoltura = h('div', { class: 'carrusel-wrap' });
    escenario.replaceChildren(envoltura);
    estado.textContent = 'Barajando las cartas…';
    carrera = correrCarrusel({
      contenedor: envoltura, items: participantes, indice,
      crearElemento: (it) => crearCarta(it.perfil, { fotoUrl: it.fotoUrl, tam: 'md', miniatura: true }),
      // corre dentro del rAF del carrusel: un error aquí no lo atraparía girar() y dejaría el carrusel detenido
      alCruzar: () => { try { if (activo()) sonido.tic(); } catch { /* sin sonido */ } },
    });
    const termino = await carrera.promesa;
    if (!termino || !activo()) return;
    if (!await dormir(PAUSA_GANADORA_MS)) return;
    mostrar(indice, true);
  }

  function mostrar(indice, animar) {
    const { perfil, fotoUrl } = participantes[indice];
    quitarResultado();
    const fondo = crearBanner(perfil.tema, '');                // la pintura de su temática (el rótulo se oculta por CSS)
    fondo.classList.add('qp-fondo');
    fondo.setAttribute('aria-hidden', 'true');
    const carta = crearCarta(perfil, { fotoUrl, tam: 'lg' });
    const otra = h('button', { type: 'button', class: 'btn big', onclick: () => girar() }, 'Girar de nuevo');
    const bloque = h('div', { class: 'qp-resultado' },
      h('div', { class: 'qp-carta' }, carta),
      h('div', { class: 'qp-texto' },
        h('h2', { class: 'qp-nombre' }, `Parte ${perfil.display_name}`),
        h('div', { class: 'qp-acciones' }, otra, botonVolver())));
    escena.append(fondo, bloque);
    resultado = [fondo, bloque];
    soltarCarta = activarEfecto(carta);
    estado.textContent = `Parte ${perfil.display_name}`;
    mazo.marcar(indice);                                       // recién ahora cuenta como salida
    bloqueadoHasta = performance.now() + BLOQUEO_TOQUES_MS;
    window.scrollTo(0, 0);
    otra.focus({ preventScroll: true });

    if (!animar || reducido()) return;
    const estilo = getComputedStyle(carta);
    const colores = ['#d9b26a', '#e8c98d', '#f4e2b8', estilo.getPropertyValue('--acento').trim(),
      estilo.getPropertyValue('--acento-2').trim()].filter(Boolean);
    sonido.pop();
    confeti = lanzarConfeti({ colores, cantidad: 130 });       // ~2 s, se quita solo
  }

  fijarVista(escena);
}
