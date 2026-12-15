// Sonidos sintetizados con WebAudio (sin archivos de audio). Opcionales y con botón de silencio.
//  - La preferencia se guarda en localStorage ('amigos-sonido': '1' o '0'); por defecto, activado.
//  - El AudioContext se crea SOLO después de un gesto del usuario (los navegadores lo exigen).
const CLAVE = 'amigos-sonido';

let activo = true;
try { activo = localStorage.getItem(CLAVE) !== '0'; } catch { /* sin storage: queda activado */ }

let ctx = null;
let hubo_gesto = false;
let ultimoTic = 0;

if (typeof window !== 'undefined') {
  const marcar = () => { hubo_gesto = true; };
  for (const tipo of ['pointerdown', 'keydown', 'touchstart']) {
    window.addEventListener(tipo, marcar, { capture: true, once: true, passive: true });
  }
}

export const sonidoActivo = () => activo;

export function alternarSonido() {
  activo = !activo;
  try { localStorage.setItem(CLAVE, activo ? '1' : '0'); } catch { /* no se pudo guardar */ }
  if (activo) clic();                                   // confirma con un clic suave
  return activo;
}

function audio() {
  if (!activo || !hubo_gesto) return null;
  if (!ctx) {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try { ctx = new Ctor(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tono({ freq = 440, fin = null, dur = 0.08, tipo = 'sine', vol = 0.1, retraso = 0 }) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + retraso;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(freq, t);
  if (fin) o.frequency.exponentialRampToValueAtTime(fin, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

function ruido({ dur = 0.25, desde = 600, hasta = 2400, vol = 0.08, retraso = 0 }) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + retraso;
  const largo = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, largo, a.sampleRate);
  const datos = buf.getChannelData(0);
  for (let i = 0; i < largo; i++) datos[i] = Math.random() * 2 - 1;
  const fuente = a.createBufferSource();
  fuente.buffer = buf;
  const filtro = a.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.Q.value = 1.2;
  filtro.frequency.setValueAtTime(desde, t);
  filtro.frequency.exponentialRampToValueAtTime(hasta, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  fuente.connect(filtro).connect(g).connect(a.destination);
  fuente.start(t);
}

/** Tic del carrusel: se llama cada vez que una carta cruza el centro (así se frena solo con la animación). */
export function tic() {
  const ahora = performance.now();
  if (ahora - ultimoTic < 30) return;                   // nunca más de ~30 por segundo
  ultimoTic = ahora;
  tono({ freq: 1100 + Math.random() * 120, fin: 700, dur: 0.05, tipo: 'triangle', vol: 0.07 });
}

/** Volteo de la carta: un "fshh" corto. */
export function voltear() {
  ruido({ dur: 0.32, desde: 500, hasta: 3200, vol: 0.07 });
  tono({ freq: 300, fin: 520, dur: 0.18, tipo: 'sine', vol: 0.04, retraso: 0.05 });
}

/** Pop del confeti. */
export function pop() {
  tono({ freq: 520, fin: 1040, dur: 0.12, tipo: 'sine', vol: 0.1 });
  ruido({ dur: 0.12, desde: 2000, hasta: 6000, vol: 0.06 });
  tono({ freq: 784, dur: 0.16, tipo: 'triangle', vol: 0.05, retraso: 0.1 });
  tono({ freq: 1046, dur: 0.2, tipo: 'triangle', vol: 0.05, retraso: 0.2 });
}

/** Clic suave de botón principal. */
export function clic() {
  tono({ freq: 640, fin: 480, dur: 0.06, tipo: 'sine', vol: 0.06 });
}
