// Confeti propio en canvas (sin librerías). Se dibuja sobre toda la pantalla, no captura clics
// y se elimina solo al terminar (o con cancelar()). Con prefers-reduced-motion no hace nada.

export const CONFETI_MS = 2000;

/**
 * lanzarConfeti({ colores, duracion, cantidad }) -> { cancelar, terminado }
 * `terminado` es una promesa que se resuelve cuando el canvas ya se quitó.
 */
export function lanzarConfeti({ colores = ['#ffffff'], duracion = CONFETI_MS, cantidad = 160, reducido } = {}) {
  const sinMovimiento = reducido ?? (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (sinMovimiento || typeof document === 'undefined') {
    return { cancelar: () => {}, terminado: Promise.resolve() };
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth;
  const H = window.innerHeight;
  const canvas = document.createElement('canvas');
  canvas.className = 'confeti';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  document.body.append(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const paleta = colores.length ? colores : ['#ffffff'];
  const piezas = Array.from({ length: cantidad }, () => {
    const angulo = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;      // abanico hacia arriba
    const fuerza = 7 + Math.random() * 9;
    return {
      x: W / 2 + (Math.random() - 0.5) * W * 0.25,
      y: H * 0.55,
      vx: Math.cos(angulo) * fuerza,
      vy: Math.sin(angulo) * fuerza,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.4,
      ancho: 6 + Math.random() * 7,
      alto: 4 + Math.random() * 5,
      color: paleta[Math.floor(Math.random() * paleta.length)],
    };
  });

  let rafId = 0;
  let activo = true;
  let resolver;
  const terminado = new Promise((r) => { resolver = r; });

  const fin = () => {
    if (!activo) return;
    activo = false;
    cancelAnimationFrame(rafId);
    canvas.remove();
    resolver();
  };

  const inicio = performance.now();
  const paso = (ahora) => {
    if (!activo) return;
    const t = ahora - inicio;
    if (t >= duracion) { fin(); return; }
    const opacidad = t > duracion * 0.7 ? 1 - (t - duracion * 0.7) / (duracion * 0.3) : 1;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = Math.max(0, opacidad);
    for (const p of piezas) {
      p.vy += 0.28;                         // gravedad
      p.vx *= 0.992;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.ancho / 2, -p.alto / 2, p.ancho, p.alto);
      ctx.restore();
    }
    rafId = requestAnimationFrame(paso);
  };
  rafId = requestAnimationFrame(paso);

  return { cancelar: fin, terminado };
}
