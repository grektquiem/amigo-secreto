// Carta coleccionable: pieza base de la interfaz.
//  - crearCarta(perfil, opciones): arma la carta (marco, arte, placa con el nombre, pie).
//  - activarEfecto(carta): inclinación 3D y brillo holográfico con pointer events.
//  - precargarCartas(perfiles): precarga las ilustraciones de las cartas.
//  - crearDorso(): dorso común de todas las cartas.
//  - crearCartaVolteable(perfil, opciones): dorso que se voltea en 3D y muestra la carta.
// Los colores del marco, la placa y el patrón vienen de css/temas.css (--carta-*).
// Todo el texto se inserta como texto (nunca innerHTML) y los estilos dinámicos usan CSSOM (CSP).
import { h } from '../../js/ui.js';
import {
  colorValido, COLOR_DEFECTO, tintaSobre, inicial, usaArteTema, usaCartaIlustrada, urlCarta, POSICION_CARTA,
} from './temas.js';

export const INCLINACION_MAX = 12;           // grados
export const VOLTEO_MS = 800;                // duración del volteo (debe coincidir con .flip-in en amigos.css)

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));
const prefiereReducido = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Arma una carta. `perfil`: { display_name, avatar_color, tema }.
 * opciones: fotoUrl, deseos (número o null), propio, href (la hace un enlace), tam ('sm'|'md'|'lg'),
 * miniatura (usa la ilustración pequeña: para tiras con muchas cartas).
 * Qué muestra el arte, por prioridad: foto > ilustración de la temática > color propio con inicial > color de la temática.
 */
export function crearCarta(perfil, { fotoUrl = null, deseos = null, propio = false, href = null, tam = 'md', miniatura = false } = {}) {
  const color = colorValido(perfil.avatar_color) ? perfil.avatar_color : COLOR_DEFECTO;

  const ilustrada = usaCartaIlustrada(perfil, !!fotoUrl);      // sin foto y con temática ilustrada: su ilustración
  const porTema = ilustrada || usaArteTema(perfil, !!fotoUrl); // sin ilustración ni color propio: colores de su temática
  const arte = h('div', { class: porTema ? 'carta-arte carta-arte-tema' : 'carta-arte' });
  if (!porTema) {
    arte.style.setProperty('--av', color);
    arte.style.setProperty('--av-ink', tintaSobre(color));
  }
  const letra = () => h('span', { class: 'carta-inicial', 'aria-hidden': 'true' }, inicial(perfil.display_name));
  if (fotoUrl) arte.append(h('img', { src: fotoUrl, alt: '', decoding: 'async', draggable: 'false' }));
  else if (ilustrada) {
    arte.classList.add('carta-arte-ilustrada');
    arte.style.setProperty('--pos-arte', POSICION_CARTA[perfil.tema] || '50% 50%');
    const img = h('img', { class: 'carta-ilustracion', alt: '', decoding: 'async', draggable: 'false' });
    img.addEventListener('load', () => img.classList.add('lista'), { once: true });
    img.addEventListener('error', () => {                      // la imagen falló: vuelve la inicial
      img.remove();
      arte.classList.remove('carta-arte-ilustrada');
      arte.append(letra());
    }, { once: true });
    img.src = urlCarta(perfil.tema, miniatura);
    arte.append(img);
    if (img.complete && img.naturalWidth > 0) img.classList.add('lista');   // ya estaba en caché
  } else arte.append(letra());

  const textoDeseos = deseos == null ? null
    : deseos === 0 ? 'Sin deseos' : `${deseos} ${deseos === 1 ? 'deseo' : 'deseos'}`;

  const cara = h('div', { class: 'carta-cara' },
    arte,
    h('div', { class: 'carta-placa' }, h('span', { class: 'carta-nombre' }, perfil.display_name)),
    h('div', { class: 'carta-pie' },
      textoDeseos ? h('span', {}, textoDeseos) : h('span', { 'aria-hidden': 'true' }, '\u00a0')));

  const interior = h('div', { class: 'carta-in' },
    h('div', { class: 'carta-marco' }, cara),
    propio ? h('span', { class: 'carta-tu' }, 'Tú') : null,
    h('span', { class: 'carta-brillo', 'aria-hidden': 'true' }));

  const etiqueta = `${perfil.display_name}${textoDeseos ? `, ${textoDeseos}` : ''}${propio ? ' (tú)' : ''}`;
  return h(href ? 'a' : 'div', {
    class: `carta carta-${tam}${ilustrada ? ' carta-ilustrada' : ''}`,
    'data-tema': perfil.tema,
    href,
    role: href ? null : 'group',
    'aria-label': href ? `${etiqueta}: ver lista de deseos` : etiqueta,
  }, interior);
}

/** Precarga en segundo plano las ilustraciones de las cartas de estos perfiles (los que van sin foto). */
export function precargarCartas(perfiles, { miniatura = false } = {}) {
  const urls = [...new Set(perfiles.filter((p) => usaCartaIlustrada(p)).map((p) => urlCarta(p.tema, miniatura)))];
  const lanzar = () => urls.forEach((u) => { const im = new Image(); im.decoding = 'async'; im.src = u; });
  if (typeof requestIdleCallback === 'function') requestIdleCallback(lanzar, { timeout: 1500 });
  else setTimeout(lanzar, 300);
}

/**
 * Inclinación 3D (máx. INCLINACION_MAX°) y brillo que siguen al puntero (mouse o dedo), y arrastre
 * ligero con retorno de resorte (un toque sin mover sigue funcionando como clic).
 * Solo escucha eventos sobre la propia carta. Devuelve la función que limpia todo.
 * Con prefers-reduced-motion: sin inclinación, solo un brillo estático leve.
 */
export function activarEfecto(carta, { reducido = prefiereReducido() } = {}) {
  if (reducido) {
    carta.classList.add('carta-estatica');
    return () => carta.classList.remove('carta-estatica');
  }
  const interior = carta.querySelector('.carta-in');
  if (!interior) return () => {};
  let raf = 0;
  let ultimo = null;
  let arrastre = null;                         // { id, x0, y0, movido } mientras el dedo/mouse está abajo
  let suprimirClic = false;                    // tras un arrastre, el "clic" no debe abrir la lista
  let temporizador = 0;

  // Un arrastre es un movimiento de más de UMBRAL px; menos que eso es un toque normal.
  const UMBRAL = 8;
  const DESPLAZ_MAX = 38;
  const suave = (d) => DESPLAZ_MAX * Math.tanh(d / DESPLAZ_MAX);   // se tensa como una liga

  const aplicar = () => {
    raf = 0;
    if (!ultimo) return;
    const r = carta.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const px = limitar((ultimo.x - r.left) / r.width, 0, 1);
    const py = limitar((ultimo.y - r.top) / r.height, 0, 1);
    interior.style.setProperty('--ry', `${((px - 0.5) * 2 * INCLINACION_MAX).toFixed(2)}deg`);
    interior.style.setProperty('--rx', `${(-(py - 0.5) * 2 * INCLINACION_MAX).toFixed(2)}deg`);
    interior.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`);
    interior.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`);
    if (arrastre && arrastre.movido) {
      interior.style.setProperty('--dx', `${suave(ultimo.x - arrastre.x0).toFixed(1)}px`);
      interior.style.setProperty('--dy', `${suave(ultimo.y - arrastre.y0).toFixed(1)}px`);
    }
    carta.classList.add('carta-activa');
  };
  const programar = () => { if (!raf) raf = requestAnimationFrame(aplicar); };
  const mover = (ev) => {
    ultimo = { x: ev.clientX, y: ev.clientY };
    if (arrastre && ev.pointerId === arrastre.id && !arrastre.movido
        && Math.hypot(ev.clientX - arrastre.x0, ev.clientY - arrastre.y0) > UMBRAL) {
      arrastre.movido = true;
      carta.classList.remove('carta-resorte');
      carta.classList.add('carta-arrastrando');
      try { carta.setPointerCapture(ev.pointerId); } catch { /* el puntero ya terminó */ }
    }
    programar();
  };
  const bajar = (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    arrastre = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, movido: false };
    mover(ev);
  };
  const soltar = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ultimo = null;
    if (arrastre && arrastre.movido) {
      suprimirClic = true;                                // el toque que termina un arrastre no abre nada
      clearTimeout(temporizador);
      temporizador = setTimeout(() => { suprimirClic = false; }, 60);
      try { carta.releasePointerCapture(arrastre.id); } catch { /* ya liberado */ }
      carta.classList.remove('carta-arrastrando');
      carta.classList.add('carta-resorte');               // vuelve a su lugar con resorte (CSS)
      interior.style.setProperty('--dx', '0px');
      interior.style.setProperty('--dy', '0px');
      setTimeout(() => carta.classList.remove('carta-resorte'), 900);
    }
    arrastre = null;
    carta.classList.remove('carta-activa');
    interior.style.setProperty('--rx', '0deg');         // vuelve suave (transition en CSS)
    interior.style.setProperty('--ry', '0deg');
  };
  const frenarClic = (ev) => {
    if (suprimirClic) { ev.preventDefault(); ev.stopPropagation(); }
  };

  carta.addEventListener('pointerenter', mover);
  carta.addEventListener('pointermove', mover);
  carta.addEventListener('pointerdown', bajar);
  carta.addEventListener('pointerleave', soltar);
  carta.addEventListener('pointercancel', soltar);
  carta.addEventListener('pointerup', soltar);
  carta.addEventListener('click', frenarClic, true);
  carta.addEventListener('dragstart', (ev) => ev.preventDefault());   // sin arrastre nativo del enlace
  return () => {
    soltar();
    clearTimeout(temporizador);
    carta.removeEventListener('pointerenter', mover);
    carta.removeEventListener('pointermove', mover);
    carta.removeEventListener('pointerdown', bajar);
    carta.removeEventListener('pointerleave', soltar);
    carta.removeEventListener('pointercancel', soltar);
    carta.removeEventListener('pointerup', soltar);
    carta.removeEventListener('click', frenarClic, true);
  };
}

/** Dorso común: oscuro, con un fino motivo dorado, "Loh' the rial" y un signo de interrogación. */
export function crearDorso({ tam = 'md' } = {}) {
  return h('div', { class: `carta carta-dorso carta-${tam}`, role: 'img', 'aria-label': 'Carta boca abajo' },
    h('div', { class: 'carta-in' },
      h('div', { class: 'carta-marco' },
        h('div', { class: 'carta-cara' },
          h('div', { class: 'dorso-patron' }),
          h('div', { class: 'dorso-emblema' },
            h('span', { class: 'dorso-signo', 'aria-hidden': 'true' }, '?'),
            h('span', { class: 'dorso-marca' }, 'Loh\' the rial'))))));
}

/**
 * Carta que empieza boca abajo. voltear() la gira en 3D (VOLTEO_MS) y devuelve una promesa
 * que se resuelve al terminar. `carta` es la carta de la cara visible (para activarle el efecto).
 */
export function crearCartaVolteable(perfil, opciones = {}) {
  const frente = crearCarta(perfil, { ...opciones, tam: 'lg' });
  const caja = h('div', { class: 'carta-flip' },
    h('div', { class: 'flip-in' },
      h('div', { class: 'flip-cara flip-dorso' }, crearDorso({ tam: 'lg' })),
      h('div', { class: 'flip-cara flip-frente' }, frente)));
  const voltear = () => new Promise((resolve) => {
    caja.classList.add('volteada');
    setTimeout(resolve, prefiereReducido() ? 0 : VOLTEO_MS);
  });
  return { el: caja, carta: frente, voltear };
}
