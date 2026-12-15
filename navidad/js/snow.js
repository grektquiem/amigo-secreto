// Nieve animada, fina y sutil. Respeta "reducir movimiento" y se puede apagar.
import { prefs } from '../../js/ui.js';

const PREF_KEY = 'buzon-nieve';

export function initSnow(canvas) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saved = prefs.get(PREF_KEY);
  let enabled = saved === null ? !reduceMotion : saved === 'on';
  let flakes = [];
  let raf = null;
  let w = 0;
  let hgt = 0;

  function makeFlake(anywhere) {
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * hgt : -8,
      r: 0.6 + Math.random() * 1.4,
      speed: 0.22 + Math.random() * 0.55,
      drift: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.4,
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    hgt = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = hgt * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(70, (w * hgt) / 17000));
    flakes = Array.from({ length: count }, () => makeFlake(true));
  }

  function tick() {
    ctx.clearRect(0, 0, w, hgt);
    ctx.fillStyle = '#eaf2ff';
    for (const f of flakes) {
      f.y += f.speed;
      f.drift += 0.01;
      f.x += Math.sin(f.drift) * 0.28;
      if (f.y > hgt + 8) Object.assign(f, makeFlake(false));
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (raf || !enabled || document.hidden) return;
    canvas.hidden = false;
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    ctx.clearRect(0, 0, w, hgt);
    if (!enabled) canvas.hidden = true;
  }

  function syncButtons() {
    document.querySelectorAll('[data-snow-toggle]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(enabled));
      btn.title = enabled ? 'Apagar nieve' : 'Encender nieve';
      btn.setAttribute('aria-label', btn.title);
    });
  }

  function toggle() {
    enabled = !enabled;
    prefs.set(PREF_KEY, enabled ? 'on' : 'off');
    enabled ? start() : stop();
    syncButtons();
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-snow-toggle]')) toggle();
  });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  window.addEventListener('resize', resize);

  resize();
  if (enabled) start(); else canvas.hidden = true;
  syncButtons();

  return { syncButtons };
}
