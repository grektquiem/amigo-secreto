// Dibujos propios de Amigos (todo SVG hecho a mano, sin imágenes externas):
//  - logoAmigos(): rotulación del título.
//  - mascota(): una caja de regalo con cara que parpadea y salta al tocarla.
//  - dibujoSorteo/Lista/Coleccion(): ilustraciones de las tarjetas de la portada.
//  - crearBanner(temaId, titulo): banner de cada temática (escena dibujada o imagen opcional).
// El marcado SVG es SIEMPRE una constante de este archivo (nada del usuario entra por aquí).
// Los colores van por clases (c1, c2, ...) que css/amigos.css resuelve con las variables de la temática.
import { h } from '../../js/ui.js';

export function svg(marcado) {
  const t = document.createElement('template');
  t.innerHTML = marcado.trim();
  return t.content.firstElementChild;
}

// ---------------------------------------------------------------------------
// Logo
// ---------------------------------------------------------------------------
export function logoAmigos() {
  return svg(`
<svg class="logo-amigos" viewBox="0 0 320 110" role="img" aria-label="Amigos" focusable="false">
  <g class="logo-mano">
    <text x="160" y="80" text-anchor="middle" class="logo-sombra" transform="translate(4 5)">Amigos</text>
    <text x="160" y="80" text-anchor="middle" class="logo-trazo">Amigos</text>
    <text x="160" y="80" text-anchor="middle" class="logo-relleno">Amigos</text>
    <path class="logo-subrayado" d="M52 94 C100 104 150 88 200 98 S268 94 276 90"/>
    <path class="logo-chispa" d="M290 22 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4z"/>
    <path class="logo-chispa" d="M24 30 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z"/>
  </g>
</svg>`);
}

// ---------------------------------------------------------------------------
// Mascota: caja de regalo con cara
// ---------------------------------------------------------------------------
export function mascota() {
  const el = svg(`
<svg class="mascota" viewBox="0 0 120 134" aria-hidden="true" focusable="false">
  <ellipse class="m-sombra" cx="60" cy="126" rx="38" ry="6"/>
  <g class="mascota-cuerpo">
    <g class="logo-mano">
      <rect class="m-caja" x="22" y="54" width="76" height="64" rx="10"/>
      <rect class="m-tapa" x="14" y="36" width="92" height="26" rx="9"/>
      <rect class="m-cinta" x="50" y="36" width="20" height="26" rx="3"/>
      <path class="m-lazo" d="M60 36 C42 36 30 20 40 14 C50 9 58 24 60 36 Z"/>
      <path class="m-lazo" d="M60 36 C78 36 90 20 80 14 C70 9 62 24 60 36 Z"/>
      <circle class="m-nudo" cx="60" cy="37" r="7"/>
    </g>
    <ellipse class="ojo" cx="44" cy="82" rx="5.5" ry="7"/>
    <ellipse class="ojo" cx="76" cy="82" rx="5.5" ry="7"/>
    <circle class="m-brillo" cx="42.5" cy="79.5" r="1.8"/>
    <circle class="m-brillo" cx="74.5" cy="79.5" r="1.8"/>
    <ellipse class="m-mejilla" cx="34" cy="96" rx="6" ry="4"/>
    <ellipse class="m-mejilla" cx="86" cy="96" rx="6" ry="4"/>
    <path class="m-boca" d="M49 94 Q60 106 71 94"/>
  </g>
</svg>`);
  // Un saltito al pasar el puntero o tocarla (solo adorno: la animación vive en el CSS).
  const saltar = () => {
    if (el.classList.contains('salta')) return;
    el.classList.add('salta');
    el.addEventListener('animationend', (ev) => {
      if (ev.animationName === 'salto') el.classList.remove('salta');
    });
  };
  el.addEventListener('pointerenter', saltar);
  el.addEventListener('pointerdown', saltar);
  return el;
}

// ---------------------------------------------------------------------------
// Ilustraciones de la portada
// ---------------------------------------------------------------------------
function cuña(cx, cy, r, a0, a1) {
  const p = (a) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  return `M${cx} ${cy} L${p(a0)} A${r} ${r} 0 0 1 ${p(a1)} Z`;
}

export function dibujoSorteo() {
  const colores = ['d-a', 'd-b', 'd-c', 'd-d', 'd-e', 'd-f'];
  const gajos = colores.map((c, i) => {
    const a0 = -Math.PI / 2 + (i * Math.PI * 2) / 6;
    return `<path class="${c}" d="${cuña(60, 66, 44, a0, a0 + (Math.PI * 2) / 6)}"/>`;
  }).join('');
  return svg(`
<svg class="dibujo" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <g class="logo-mano">${gajos}
    <circle class="d-borde" cx="60" cy="66" r="44"/>
    <circle class="d-centro" cx="60" cy="66" r="9"/>
    <path class="d-flecha" d="M52 8 L68 8 L60 30 Z"/>
    <path class="d-chispa" d="M104 20 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z"/>
    <path class="d-chispa" d="M12 30 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z"/>
  </g>
</svg>`);
}

export function dibujoLista() {
  return svg(`
<svg class="dibujo" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <g class="logo-mano">
    <rect class="d-hoja" x="22" y="12" width="68" height="92" rx="7"/>
    <path class="d-linea" d="M34 36 H78 M34 52 H78 M34 68 H64 M34 84 H72"/>
    <path class="d-visto" d="M30 33 l4 4 7-8"/>
    <path class="d-visto" d="M30 49 l4 4 7-8"/>
    <g transform="rotate(38 92 78)">
      <rect class="d-lapiz" x="86" y="40" width="12" height="52" rx="2"/>
      <path class="d-punta" d="M86 92 L98 92 L92 106 Z"/>
      <rect class="d-goma" x="86" y="34" width="12" height="8" rx="2"/>
    </g>
  </g>
</svg>`);
}

export function dibujoColeccion() {
  return svg(`
<svg class="dibujo" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <g class="logo-mano">
    <rect class="d-carta1" x="14" y="26" width="46" height="64" rx="7" transform="rotate(-16 37 58)"/>
    <rect class="d-carta2" x="64" y="26" width="46" height="64" rx="7" transform="rotate(14 87 58)"/>
    <rect class="d-carta3" x="38" y="18" width="46" height="64" rx="7"/>
    <circle class="d-circulo" cx="61" cy="44" r="12"/>
    <path class="d-estrella" d="M61 37 l2.4 5 5.4 .8 -3.9 3.8 .9 5.4 -4.8 -2.6 -4.8 2.6 .9 -5.4 -3.9 -3.8 5.4 -.8z"/>
    <path class="d-linea" d="M46 68 H76"/>
  </g>
</svg>`);
}

// ---------------------------------------------------------------------------
// Banner de cada temática
// ---------------------------------------------------------------------------
const olas = (y, clase, alto = 14) =>
  `<path class="${clase}" d="M0 ${y} Q50 ${y - alto} 100 ${y} T200 ${y} T300 ${y} T400 ${y} T500 ${y} T600 ${y} T700 ${y} T800 ${y} V240 H0Z"/>`;

const ESCENAS = {
  'stephen-king': `
    <defs>
      <linearGradient id="cielo-torre" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2a0409"/><stop offset=".55" stop-color="#a50f1d"/><stop offset="1" stop-color="#f0603a"/>
      </linearGradient>
      <linearGradient id="arena-torre" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d9a85c"/><stop offset="1" stop-color="#9a6b32"/>
      </linearGradient>
    </defs>
    <rect fill="url(#cielo-torre)" x="0" y="0" width="800" height="200"/>
    <g fill="#2a0409" opacity=".55">
      <path d="M0 14 L640 34 L0 56Z"/><path d="M0 84 L640 40 L0 122Z"/><path d="M800 20 L650 36 L800 62Z"/><path d="M800 96 L650 42 L800 130Z"/>
    </g>
    <g fill="#ffb27a" opacity=".22"><path d="M0 62 L640 38 L0 76Z"/><path d="M800 70 L650 40 L800 82Z"/></g>
    <path fill="none" stroke="#0b0b0e" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" d="M510 112 Q522 98 532 112 Q542 98 554 110"/>
    <ellipse fill="#0b0b0e" cx="532" cy="113" rx="5" ry="3"/>
    <path fill="url(#arena-torre)" d="M0 192 Q200 182 400 190 T800 188 V240 H0Z"/>
    <path fill="#0b0b0e" d="M614 194 L628 30 H652 L666 194Z"/>
    <path fill="#0b0b0e" d="M622 34 L626 8 H654 L658 34Z"/><path fill="#0b0b0e" d="M630 10 L634 0 H646 L650 10Z"/>
    ${Array.from({ length: 9 }, (_, i) => `<circle fill="#ffcf6b" cx="${640 + Math.round(7 * Math.sin(i * 1.4))}" cy="${48 + i * 16}" r="2.6"/>`).join('')}
    <path fill="#7a4f22" opacity=".55" d="M0 214 Q200 204 400 214 T800 210 V240 H0Z"/>
    <path fill="#1f3b22" d="M340 240 Q400 202 480 210 T640 206 T800 204 V240Z"/>
    ${Array.from({ length: 30 }, (_, i) => {
      const x = 372 + i * 14.5 + (i % 3) * 3; const y = 204 + ((i * 7) % 16);
      return `<path fill="none" stroke="#1f3b22" stroke-width="2" d="M${x} ${y + 5} V240"/><circle fill="#d3162c" cx="${x}" cy="${y}" r="6"/><circle fill="#7a0912" cx="${x}" cy="${y}" r="2.6"/>`;
    }).join('')}`,
  'percy-jackson': `
    <circle class="c2" cx="140" cy="64" r="26" opacity=".35"/>
    <path class="c2" d="M640 70 V190 M612 76 V104 Q612 124 640 124 Q668 124 668 104 V76 M640 62 L632 78 M640 62 L648 78" fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    ${olas(170, 'c1', 16)}
    <path class="c2" opacity=".55" d="M0 200 Q50 184 100 200 T200 200 T300 200 T400 200 T500 200 T600 200 T700 200 T800 200 V240 H0Z"/>`,
  friends: `
    <circle class="cb" opacity=".35" cx="90" cy="60" r="16"/><circle class="c2" opacity=".6" cx="190" cy="110" r="22"/>
    <circle class="c3" opacity=".7" cx="320" cy="50" r="14"/><circle class="cb" opacity=".3" cx="640" cy="70" r="24"/>
    <circle class="c2" opacity=".5" cx="740" cy="130" r="14"/>
    <rect class="c2" x="300" y="150" width="300" height="70" rx="22"/>
    <rect class="c3" x="276" y="130" width="60" height="100" rx="22"/>
    <rect class="c3" x="564" y="130" width="60" height="100" rx="22"/>
    <rect class="c2" x="320" y="100" width="260" height="70" rx="24"/>
    <rect class="cb" opacity=".25" x="536" y="34" width="84" height="62" rx="4"/><rect class="c3" fill="none" x="536" y="34" width="84" height="62" rx="4" stroke-width="7"/><path class="c3" d="M550 88 L570 62 L584 78 L596 66 L610 88Z"/>`,
  'one-piece': `
    <path class="cb" opacity=".22" d="M0 40 L800 40 L800 130 L0 130Z"/>
    <path class="c3" opacity=".6" d="M70 100 Q200 40 330 100 T560 90" fill="none" stroke-width="5" stroke-dasharray="3 12" stroke-linecap="round"/>
    <path class="c3" d="M610 70 l30 30 M640 70 l-30 30" stroke-width="9" stroke-linecap="round"/>
    ${olas(190, 'c1', 12)}
    <g transform="translate(250 -12)">
      <path class="c3" d="M180 180 L300 180 L282 206 L198 206Z"/>
      <path class="ct" d="M240 180 V74 L300 170 Z"/>
      <path class="ct" d="M236 176 V96 L190 170 Z"/>
      <path class="c2" d="M240 74 V56 L266 64Z"/>
      <circle class="cb" cx="262" cy="148" r="6"/>
    </g>`,
  cobreloa: `
    <circle class="cb" opacity=".85" cx="660" cy="62" r="34"/>
    <path class="c3" opacity=".55" d="M0 170 Q120 100 260 160 T520 150 T800 130 V240 H0Z"/>
    <path class="c1" d="M0 205 Q160 165 320 200 T640 196 T800 188 V240 H0Z"/>
    <path class="cb" fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" d="M440 198 V140 H570 V198"/>
    <path class="cb" opacity=".4" fill="none" stroke-width="2" d="M440 158 H570 M440 176 H570 M470 140 V198 M500 140 V198 M530 140 V198 M556 140 V198"/>
    <circle class="cb" cx="400" cy="200" r="15"/><path class="ct" d="M400 192 l6 5 -2 7 h-8 l-2 -7z"/>`,
  'hot-wheels': `
    <path class="c3" d="M0 176 H800 V214 H0Z"/>
    <path class="cb" d="M0 195 H800" fill="none" stroke-width="4" stroke-dasharray="26 18"/>
    <path fill="none" stroke="#ffffff" stroke-opacity=".75" stroke-width="4" stroke-linecap="round" d="M410 112 H480 M380 134 H468 M424 156 H490"/>
    <g transform="translate(485 176)">
      <path fill="#ff2d1a" d="M30 -2 C10 -34 40 -52 54 -34 C62 -70 90 -70 98 -40 C108 -62 120 -34 112 -2Z"/>
      <path fill="#ff8a00" d="M44 -2 C30 -24 52 -38 60 -24 C66 -50 82 -48 86 -26 C94 -40 100 -22 98 -2Z"/>
      <path fill="#ffe14a" d="M58 -2 C50 -14 64 -22 68 -12 C72 -28 82 -24 82 -2Z"/>
    </g>
    <g transform="translate(560 176)">
      <path fill="#e8262a" stroke="#1d1a22" stroke-width="3" stroke-linejoin="round" d="M0 -18 L6 -34 L44 -40 L66 -62 L108 -62 L132 -40 L156 -34 L160 -18 Z"/>
      <path fill="#bfe6ff" stroke="#1d1a22" stroke-width="3" stroke-linejoin="round" d="M70 -57 L104 -57 L120 -41 L54 -41Z"/>
      <rect x="10" y="-30" width="60" height="5" fill="#fff"/>
      <circle cx="34" cy="-12" r="16" fill="#1d1a22"/><circle cx="34" cy="-12" r="6" fill="#d8d8d8"/>
      <circle cx="128" cy="-12" r="16" fill="#1d1a22"/><circle cx="128" cy="-12" r="6" fill="#d8d8d8"/>
    </g>
    <g class="cb"><rect x="92" y="30" width="20" height="20"/><rect x="132" y="30" width="20" height="20"/><rect x="112" y="50" width="20" height="20"/><rect x="152" y="50" width="20" height="20"/><rect x="92" y="70" width="20" height="20"/><rect x="132" y="70" width="20" height="20"/></g>
    <rect class="ct" x="88" y="30" width="4" height="150"/>`,
  espacio: `
    <circle class="cb" opacity=".8" cx="90" cy="50" r="3"/><circle class="cb" opacity=".6" cx="210" cy="120" r="2.5"/>
    <circle class="cb" opacity=".8" cx="340" cy="40" r="3"/><circle class="cb" opacity=".6" cx="480" cy="90" r="2.5"/>
    <circle class="cb" opacity=".8" cx="560" cy="30" r="3"/><circle class="cb" opacity=".7" cx="760" cy="150" r="3"/>
    <circle class="c3" cx="640" cy="120" r="48"/><ellipse class="c2" cx="640" cy="120" rx="86" ry="14" opacity=".8" transform="rotate(-18 640 120)"/>
    <circle class="c2" cx="440" cy="190" r="22" opacity=".7"/><circle class="cb" opacity=".25" cx="432" cy="183" r="7"/>`,
  oceano: `
    ${olas(120, 'c2', 14)}
    ${olas(160, 'c3', 16)}
    ${olas(200, 'c1', 12)}
    <circle class="cb" opacity=".6" cx="120" cy="80" r="9"/><circle class="cb" opacity=".5" cx="150" cy="50" r="6"/>
    <circle class="cb" opacity=".6" cx="560" cy="70" r="10"/><circle class="cb" opacity=".5" cx="590" cy="36" r="5"/>`,
  bosque: `
    <circle class="c3" opacity=".75" cx="690" cy="52" r="24"/>
    <path class="c2" opacity=".5" d="M0 190 Q120 140 260 180 T520 170 T800 175 V240 H0Z"/>
    <g class="c1"><path d="M300 210 L346 100 L392 210Z"/><path d="M312 150 L346 70 L380 150Z"/><path d="M470 214 L520 110 L570 214Z"/><path d="M480 156 L520 84 L560 156Z"/><path d="M596 206 L640 120 L684 206Z"/><path d="M606 160 L640 96 L674 160Z"/></g>
    <g class="cn" opacity=".85"><rect x="342" y="208" width="8" height="26"/><rect x="516" y="212" width="8" height="22"/><rect x="636" y="204" width="8" height="30"/></g>
    <path class="c1" d="M0 214 Q200 196 400 214 T800 208 V240 H0Z"/>`,
  neon: `
    <path class="c3" opacity=".7" d="M0 150 H800 M0 180 H800 M0 210 H800 M100 130 L40 240 M300 130 L270 240 M500 130 L530 240 M700 130 L760 240" fill="none" stroke-width="3"/>
    <circle class="c3" cx="620" cy="70" r="40"/><path class="ct" d="M580 62 H660 M584 78 H656" stroke-width="6"/>
    <path class="c2" d="M120 100 l16 -36 16 36z" opacity=".9"/>`,
  retro80: `
    <circle class="c3" cx="400" cy="120" r="70"/>
    <path class="ct" opacity=".55" d="M330 130 H470 M335 146 H465 M345 162 H455" stroke-width="6"/>
    <path class="c2" d="M0 190 H800 M0 215 H800 M120 170 L40 240 M300 170 L260 240 M500 170 L540 240 M680 170 L760 240" fill="none" stroke-width="3"/>`,
  pastel: `
    <path class="c3" fill="none" stroke-width="14" opacity=".85" d="M280 214 A110 110 0 0 1 500 214"/>
    <path class="c2" fill="none" stroke-width="14" opacity=".85" d="M298 214 A92 92 0 0 1 482 214"/>
    <path class="cb" fill="none" stroke-width="14" opacity=".9" d="M316 214 A74 74 0 0 1 464 214"/>
    <g class="cb"><ellipse cx="270" cy="204" rx="34" ry="18"/><ellipse cx="300" cy="196" rx="26" ry="20"/><ellipse cx="236" cy="206" rx="26" ry="14"/>
    <ellipse cx="510" cy="204" rx="34" ry="18"/><ellipse cx="480" cy="196" rx="26" ry="20"/><ellipse cx="544" cy="206" rx="26" ry="14"/>
    <ellipse cx="560" cy="80" rx="40" ry="16"/><ellipse cx="584" cy="68" rx="24" ry="16"/></g>
    <circle class="c3" opacity=".9" cx="200" cy="90" r="14"/><circle class="c2" opacity=".8" cx="360" cy="70" r="9"/>`,
  fuego: `
    <path fill="#c62912" d="M330 222 C300 170 350 150 342 96 C392 128 408 168 396 200 C410 180 424 160 420 130 C456 160 468 200 452 222Z"/>
    <path fill="#ff7a00" d="M356 222 C336 190 366 176 360 138 C394 160 404 190 394 222Z"/>
    <path fill="#ffc400" d="M374 222 C362 204 380 196 378 176 C396 190 400 206 394 222Z"/>
    <path fill="#c62912" d="M470 222 C456 196 480 186 476 160 C500 176 506 200 498 222Z" opacity=".9"/>
    <path fill="#ff7a00" d="M290 222 C280 200 296 192 292 172 C312 186 316 206 310 222Z" opacity=".9"/>
    <path class="ct" d="M300 224 L500 208 L504 226 L304 238Z"/><path class="cn" d="M310 210 L506 232 L500 240 L304 222Z"/>`,
  'minimal-oscuro': `
    <path class="cb" opacity=".85" d="M512 44 A32 32 0 1 0 540 96 A26 26 0 1 1 512 44Z"/>
    <circle class="cb" opacity=".7" cx="330" cy="60" r="2.5"/><circle class="cb" opacity=".6" cx="600" cy="130" r="2.5"/><circle class="cb" opacity=".6" cx="250" cy="120" r="2.5"/><circle class="cb" opacity=".7" cx="690" cy="50" r="2.5"/>
    <path class="cb" opacity=".18" d="M0 190 L140 120 L240 170 L380 100 L520 180 L660 124 L800 180 V240 H0Z"/>
    <path class="c2" opacity=".5" d="M0 214 L160 168 L300 204 L460 160 L620 210 L800 170 V240 H0Z"/>`,
};

// En móvil el banner es casi cuadrado: se muestra solo la franja [x, ancho] donde está lo importante de cada escena.
const VISTA_MOVIL = {
  'stephen-king': [330, 440], 'percy-jackson': [330, 440], friends: [200, 440], 'one-piece': [190, 440],
  cobreloa: [300, 440], 'hot-wheels': [330, 440], espacio: [330, 440], oceano: [200, 440], bosque: [250, 440],
  neon: [330, 440], retro80: [180, 440], pastel: [160, 440], fuego: [200, 440], 'minimal-oscuro': [160, 440],
};

// Temáticas con banner de imagen (img/temas/<id>.webp). Se cambia VERSION_IMAGENES al reemplazar una imagen para romper la caché.
export const TEMAS_CON_IMAGEN = new Set(['percy-jackson', 'friends', 'one-piece', 'cobreloa', 'stephen-king', 'hot-wheels']);
const VERSION_IMAGENES = 2;
const urlImagenTema = (id) => new URL(`img/temas/${id}.webp?v=${VERSION_IMAGENES}`, document.baseURI).href;

/** Precarga en segundo plano (sin bloquear) los banners de las temáticas dadas; luego están en la caché del navegador. */
export function precargarBanners(ids) {
  const lista = [...new Set(ids)].filter((id) => TEMAS_CON_IMAGEN.has(id));
  const lanzar = () => lista.forEach((id) => { const im = new Image(); im.decoding = 'async'; im.src = urlImagenTema(id); });
  if (typeof requestIdleCallback === 'function') requestIdleCallback(lanzar, { timeout: 1500 });
  else setTimeout(lanzar, 300);
}

/**
 * Banner de una temática. Con imagen: nace con el <img> directo (sin sonda) sobre el color base de la temática y aparece
 * con un fundido corto; el dibujo SVG solo se inserta si la imagen falla. Sin imagen: solo el dibujo.
 * `titulo` va en un rótulo de fondo sólido (legible sobre cualquier imagen).
 */
export function crearBanner(temaId, titulo, { subtitulo = null } = {}) {
  const movil = typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;
  const [x0, ancho] = movil ? (VISTA_MOVIL[temaId] || [180, 440]) : [0, 800];
  const crearEscena = () => svg(`<svg class="banner-escena" viewBox="${x0} 0 ${ancho} 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false"><g>${ESCENAS[temaId] || ESCENAS['minimal-oscuro']}</g></svg>`);
  const conImagen = TEMAS_CON_IMAGEN.has(temaId);
  const el = h('div', { class: conImagen ? 'banner-tema con-imagen' : 'banner-tema', 'data-tema': temaId },
    conImagen ? null : crearEscena(),
    h('div', { class: 'banner-rotulo' },
      h('h1', {}, titulo),
      subtitulo ? h('p', {}, subtitulo) : null));
  if (conImagen) {
    const img = h('img', { class: 'banner-foto', alt: '', decoding: 'async', fetchpriority: 'high' });
    img.addEventListener('load', () => img.classList.add('lista'), { once: true });
    img.addEventListener('error', () => {            // la imagen falló: se muestra el dibujo
      img.remove();
      el.classList.remove('con-imagen');
      el.prepend(crearEscena());
    }, { once: true });
    img.src = urlImagenTema(temaId);
    el.prepend(img);
    if (img.complete && img.naturalWidth > 0) img.classList.add('lista');   // ya estaba en caché
  }
  return el;
}
