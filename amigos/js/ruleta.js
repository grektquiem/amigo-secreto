// Ruleta del amigo secreto. La lógica de ángulos es pura (se prueba en Node);
// solo dibujarRuleta / girarRuleta usan canvas y requestAnimationFrame.
//
// Convención: el ángulo se mide en el sentido de las agujas del reloj, con 0 = arriba.
// El puntero está fijo arriba (ángulo 0). El segmento i ocupa [theta + i·seg, theta + (i+1)·seg).
// Está bajo el puntero cuando mod(-theta, 2π) cae en [i·seg, (i+1)·seg).

import { colorValido, tintaSobre, inicial, COLOR_DEFECTO } from './temas.js';

export const DURACION_MS = 4500;            // duración total del giro (constante configurable, máx. 5000)
export const DURACION_REDUCIDA_MS = 800;    // con prefers-reduced-motion
export const VUELTAS = 5;                   // vueltas completas antes de frenar
export const VUELTAS_REDUCIDAS = 1;
export const DURACION_MAXIMA_MS = 5000;

const DOS_PI = Math.PI * 2;
const TINTA = '#2a2230';                    // trazo del estilo dibujado (solo dibujo)

/** Frenado gradual: arranca rápido y desacelera hasta cero. */
export const easeOutCubic = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

export const duracionEfectiva = (reducido) =>
  Math.min(reducido ? DURACION_REDUCIDA_MS : DURACION_MS, DURACION_MAXIMA_MS);

const mod = (a, m) => ((a % m) + m) % m;

/** Índice del segmento que queda bajo el puntero para un ángulo theta. */
export function indiceBajoPuntero(theta, n) {
  const seg = DOS_PI / n;
  return Math.min(n - 1, Math.floor(mod(-theta, DOS_PI) / seg));
}

/**
 * Ángulo final para que el puntero quede dentro del segmento `indice`.
 * `desplazamiento` (-0.4..0.4) mueve el punto de parada dentro del segmento
 * (0 = justo al centro) para que no se vea siempre igual.
 */
export function anguloFinal(n, indice, { vueltas = VUELTAS, desplazamiento = 0 } = {}) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('La ruleta necesita al menos 1 segmento');
  if (!Number.isInteger(indice) || indice < 0 || indice >= n) throw new RangeError('Índice fuera de rango');
  const d = Math.max(-0.4, Math.min(0.4, desplazamiento));
  const seg = DOS_PI / n;
  return vueltas * DOS_PI + (DOS_PI - (indice + 0.5 + d) * seg);
}

/** Ángulo en el instante `ms` desde que empezó el giro. */
export const anguloEnTiempo = (ms, final, duracion) => final * easeOutCubic(ms / duracion);

// ---------------------------------------------------------------------------
// Dibujo (canvas)
// ---------------------------------------------------------------------------

/** Carga las fotos de los segmentos. Devuelve Map id -> HTMLImageElement | null. */
export function cargarImagenes(items, esperaMaxMs = 2500) {
  const mapa = new Map();
  const tareas = items.map((it) => new Promise((resolve) => {
    if (!it.foto) { mapa.set(it.id, null); resolve(); return; }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { mapa.set(it.id, img); resolve(); };
    img.onerror = () => { mapa.set(it.id, null); resolve(); };
    img.src = it.foto;
  }));
  return Promise.race([
    Promise.all(tareas),
    new Promise((r) => setTimeout(r, esperaMaxMs)),
  ]).then(() => mapa);
}

/** Dibuja la ruleta rotada `theta`. items: [{id, nombre, color, foto, pos?}] */
export function dibujarRuleta(canvas, items, theta, imagenes = new Map()) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const c = W / 2;
  const R = c - 14;
  const n = items.length;
  const seg = DOS_PI / n;
  const base = -Math.PI / 2;                 // 0 del modelo = arriba en el canvas

  ctx.clearRect(0, 0, W, W);

  // Segmentos
  for (let i = 0; i < n; i++) {
    const a0 = base + theta + i * seg;
    const color = colorValido(items[i].color) ? items[i].color : COLOR_DEFECTO;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, R, a0, a0 + seg);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = TINTA;                 // trazo oscuro, como dibujado a lápiz
    ctx.stroke();
  }

  // Aro exterior
  ctx.beginPath();
  ctx.arc(c, c, R + 3, 0, DOS_PI);
  ctx.lineWidth = 8;
  ctx.strokeStyle = TINTA;
  ctx.stroke();

  // Avatares (foto o inicial sobre el color)
  const rAv = Math.min(R * 0.2, n > 1 ? R * 0.62 * Math.sin(Math.min(seg, Math.PI) / 2) * 0.85 : R * 0.2);
  for (let i = 0; i < n; i++) {
    const ang = base + theta + (i + 0.5) * seg;
    const x = n === 1 ? c : c + Math.cos(ang) * R * 0.62;
    const y = n === 1 ? c : c + Math.sin(ang) * R * 0.62;
    const color = colorValido(items[i].color) ? items[i].color : COLOR_DEFECTO;
    const img = imagenes.get(items[i].id);

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, rAv, 0, DOS_PI);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (img) {
      ctx.clip();
      // recorte cuadrado centrado (o según `pos` "x% y%" de la ilustración); una foto cuadrada se ve entera
      const lado = Math.min(img.naturalWidth, img.naturalHeight);
      const [fx, fy] = String(items[i].pos || '50% 50%').split(' ').map((v) => (parseFloat(v) || 50) / 100);
      ctx.drawImage(img, (img.naturalWidth - lado) * fx, (img.naturalHeight - lado) * fy, lado, lado,
        x - rAv, y - rAv, rAv * 2, rAv * 2);
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(x, y, rAv, 0, DOS_PI);
    ctx.lineWidth = 5;
    ctx.strokeStyle = TINTA;
    ctx.stroke();

    if (!img) {
      ctx.fillStyle = tintaSobre(color);
      ctx.font = `800 ${Math.round(rAv * 1.1)}px Nunito, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(inicial(items[i].nombre), x, y + 2);
    }
  }

  // Centro
  ctx.beginPath();
  ctx.arc(c, c, R * 0.12, 0, DOS_PI);
  ctx.fillStyle = '#fffdf6';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = TINTA;
  ctx.stroke();

  // Puntero fijo arriba: flecha dibujada a mano (solo estilo; la posición no cambia)
  ctx.beginPath();
  ctx.moveTo(c - 24, 4);
  ctx.quadraticCurveTo(c - 4, 10, c - 2, 58);
  ctx.quadraticCurveTo(c + 4, 12, c + 25, 3);
  ctx.quadraticCurveTo(c, -2, c - 24, 4);
  ctx.closePath();
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = TINTA;
  ctx.stroke();
}

/**
 * Hace girar la ruleta hasta detenerse en `indice`.
 * Devuelve { promesa, cancelar }. La promesa se resuelve al detenerse.
 */
export function girarRuleta({ canvas, items, indice, imagenes, reducido = false, alCambiarSegmento = null }) {
  const duracion = duracionEfectiva(reducido);
  const final = anguloFinal(items.length, indice, {
    vueltas: reducido ? VUELTAS_REDUCIDAS : VUELTAS,
    desplazamiento: (Math.random() - 0.5) * 0.6,
  });
  let cancelado = false;
  let rafId = 0;
  let segmentoPrevio = -1;

  const promesa = new Promise((resolve) => {
    const inicio = performance.now();
    const paso = (ahora) => {
      if (cancelado) { resolve(false); return; }
      const ms = ahora - inicio;
      const theta = ms >= duracion ? final : anguloEnTiempo(ms, final, duracion);
      dibujarRuleta(canvas, items, theta, imagenes);
      if (alCambiarSegmento) {                               // aviso opcional (para el tic del sonido)
        const seg = indiceBajoPuntero(theta, items.length);
        if (seg !== segmentoPrevio) { if (segmentoPrevio !== -1) alCambiarSegmento(seg); segmentoPrevio = seg; }
      }
      if (ms >= duracion) { resolve(true); return; }
      rafId = requestAnimationFrame(paso);
    };
    rafId = requestAnimationFrame(paso);
  });

  return { promesa, duracion, final, cancelar: () => { cancelado = true; cancelAnimationFrame(rafId); } };
}
