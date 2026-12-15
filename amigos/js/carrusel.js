// Carrusel del sorteo: una tira de cartas que pasa rápido como un mazo y frena hasta dejar bajo el foco
// la carta del amigo secreto. La matemática es pura (se prueba en Node); solo correrCarrusel toca el DOM.
// Este módulo no importa nada: la carta de cada participante la arma quien lo llama (crearElemento).
//
// Modelo: la tira es periódica (participante i, i+n, i+2n... en el mismo orden). `s` es la coordenada de la tira
// que está bajo el centro del carrusel; la ranura k ocupa [k·paso, (k+1)·paso). Bajo el centro está la ranura
// floor(s / paso) y, por la periodicidad, el participante mod(floor(s / paso), n).
// Como la tira es periódica, solo se dibujan n + 2·b ranuras y se desplaza módulo n·paso: sin saltos visibles.

export const DURACION_MS = 4500;            // duración total del recorrido (constante configurable, máx. 5000)
export const DURACION_MAXIMA_MS = 5000;
export const CARTAS_PASADAS = 42;           // cuántas cartas pasan, aproximadamente, antes de frenar
export const HUECO_PX = 14;                 // espacio entre cartas

const mod = (a, m) => ((a % m) + m) % m;
const acotar = (v, min, max) => Math.min(max, Math.max(min, v));

/** Frenado gradual: arranca rapidísimo y desacelera hasta cero justo al final. */
export const easeOutQuart = (t) => 1 - (1 - acotar(t, 0, 1)) ** 4;

export const duracionEfectiva = () => Math.min(DURACION_MS, DURACION_MAXIMA_MS);

/** Vueltas completas a la tira para que pasen CARTAS_PASADAS cartas aunque haya pocos participantes. */
export const vueltasPara = (n) => Math.max(2, Math.ceil(CARTAS_PASADAS / n));

/** Coordenada de inicio: la carta 0 centrada. */
export const posicionInicial = (paso) => paso * 0.5;

/**
 * Coordenada final: la ranura (vueltas·n + indice) centrada. `desplazamiento` (-0.4..0.4) la corre dentro de la ranura
 * (0 = justo al centro). Con el valor por defecto la carta queda exactamente bajo el foco.
 */
export function posicionFinal(n, indice, paso, { vueltas = vueltasPara(n), desplazamiento = 0 } = {}) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('El carrusel necesita al menos 1 participante');
  if (!Number.isInteger(indice) || indice < 0 || indice >= n) throw new RangeError('Índice fuera de rango');
  if (!(paso > 0)) throw new RangeError('El paso debe ser positivo');
  const d = acotar(desplazamiento, -0.4, 0.4);
  return (vueltas * n + indice + 0.5 + d) * paso;
}

/** Posición `s` en el instante `ms` desde el inicio (termina exactamente en `fin`). */
export const posicionEnTiempo = (ms, ini, fin, duracion) => (ms >= duracion ? fin : ini + (fin - ini) * easeOutQuart(ms / duracion));

/** Participante que queda bajo el foco con la tira en la coordenada `s`. */
export const indiceEnCentro = (s, n, paso) => mod(Math.floor(s / paso), n);

/** Ranura dibujada (0..n-1) que queda bajo el foco cuando la tira se desplaza módulo n·paso (lo que hace el DOM). */
export const ranuraCentrada = (s, n, paso) => Math.floor(mod(s, n * paso) / paso);

/** Participante que muestra la ranura k (la tira repite el orden). */
export const participanteDeRanura = (k, n) => mod(k, n);

/** Medidas según el ancho disponible: ancho de carta, paso, y ranuras extra a cada lado para cubrir el ancho. */
export function geometria(anchoVista, n) {
  const carta = Math.round(acotar(anchoVista * 0.34, 100, 170));
  const paso = carta + HUECO_PX;
  const b = Math.ceil(anchoVista / 2 / paso) + 2;
  return { carta, paso, b, periodo: n * paso };
}

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------

/**
 * Monta el carrusel dentro de `contenedor` (ya en el documento) y lo hace correr hasta `indice`.
 * items: lista de participantes (el orden es el de la tira). crearElemento(item) devuelve la carta (Element).
 * alCruzar() se llama cada vez que una carta cruza el centro (para el "tic" del sonido).
 * Devuelve { promesa, cancelar, duracion, final }. La promesa vale true al detenerse y false si se cancela.
 */
export function correrCarrusel({ contenedor, items, indice, crearElemento, alCruzar = null }) {
  const n = items.length;
  const vista = contenedor.clientWidth || 360;
  const { carta, paso, b, periodo } = geometria(vista, n);
  const duracion = duracionEfectiva();
  const ini = posicionInicial(paso);
  const fin = posicionFinal(n, indice, paso);

  const caja = document.createElement('div');
  caja.className = 'carrusel';
  caja.style.setProperty('--cw', `${carta}px`);
  caja.style.setProperty('--paso', `${paso}px`);
  const foco = document.createElement('div');
  foco.className = 'carrusel-foco';
  foco.setAttribute('aria-hidden', 'true');
  const pista = document.createElement('div');
  pista.className = 'carrusel-pista';
  pista.setAttribute('aria-hidden', 'true');

  const ranuras = [];
  for (let k = -b; k < n + b; k++) {
    const ranura = document.createElement('div');
    ranura.className = 'carrusel-ranura';
    ranura.style.setProperty('--x', `${k * paso}px`);
    const el = crearElemento(items[participanteDeRanura(k, n)]);
    ranura.append(el);
    pista.append(ranura);
    ranuras.push({ k, ranura, el });
  }
  caja.append(foco, pista);
  contenedor.append(caja);

  let cancelado = false;
  let rafId = 0;
  let previa = Math.floor(ini / paso);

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
    const paso_ = (ahora) => {
      if (cancelado) { resolve(false); return; }
      const ms = ahora - inicio;
      const s = posicionEnTiempo(ms, ini, fin, duracion);
      dibujar(s);
      const actual = Math.floor(s / paso);
      if (actual !== previa) { previa = actual; if (alCruzar) alCruzar(); }
      if (ms >= duracion) {
        const k = ranuraCentrada(fin, n, paso);
        caja.classList.add('aterrizada');
        const centrada = ranuras.find((r) => r.k === k);
        if (centrada) centrada.ranura.classList.add('ganadora');
        resolve(true);
        return;
      }
      rafId = requestAnimationFrame(paso_);
    };
    rafId = requestAnimationFrame(paso_);
  });

  return {
    promesa, duracion, final: fin, paso,
    cancelar: () => { cancelado = true; cancelAnimationFrame(rafId); },
    quitar: () => caja.remove(),
    el: caja,
  };
}
