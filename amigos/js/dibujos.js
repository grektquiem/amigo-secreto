// Imágenes y dibujos de Loh' the rial (sin imágenes externas):
//  - iconoLinea(tipo): iconos de línea fina de las tarjetas de inicio.
//  - crearBanner(temaId, titulo): banner de cada temática (pintura; el dibujo SVG solo es el respaldo si falta la imagen).
//  - crearFondoTema(temaId): la misma pintura a pantalla completa y oscurecida (fondo de la revelación del sorteo).
// El marcado SVG es SIEMPRE una constante de este archivo (nada del usuario entra por aquí).
// Los colores van por clases (c1, c2, ...) que css/amigos.css resuelve con las variables de la temática.
import { h } from '../../js/ui.js';

export function svg(marcado) {
  const t = document.createElement('template');
  t.innerHTML = marcado.trim();
  return t.content.firstElementChild;
}

// ---------------------------------------------------------------------------
// Iconos de línea fina (portada de inicio)
// ---------------------------------------------------------------------------
const ICONOS = {
  sorteo: '<rect x="5" y="7" width="22" height="30" rx="3"/><path d="M12 4.5h19a3 3 0 0 1 3 3V32"/><path d="m16 16 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"/>',
  lista: '<path d="M10 5h20l5 5v29H10z"/><path d="M16 17h14M16 24h14M16 31h8"/>',
  coleccion: '<rect x="4" y="12" width="17" height="24" rx="2.5" transform="rotate(-10 12 24)"/><rect x="25" y="12" width="17" height="24" rx="2.5" transform="rotate(10 33 24)"/><rect x="14.5" y="8" width="17" height="24" rx="2.5"/>',
};

/** Icono de línea fina (trazo currentColor) para las tarjetas de inicio. */
export function iconoLinea(tipo) {
  return svg(`<svg class="icono-linea" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${ICONOS[tipo] || ''}</svg>`);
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
export const urlImagenTema = (id) => new URL(`img/temas/${id}.webp?v=${VERSION_IMAGENES}`, document.baseURI).href;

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

/** Pintura de la temática como fondo de pantalla (se oscurece por CSS). Sin imagen: queda solo el tinte de la temática. */
export function crearFondoTema(temaId) {
  const el = h('div', { class: 'sorteo-banner', 'data-tema': temaId });
  if (TEMAS_CON_IMAGEN.has(temaId)) {
    const img = h('img', { class: 'banner-foto', alt: '', decoding: 'async' });
    img.addEventListener('load', () => img.classList.add('lista'), { once: true });
    img.addEventListener('error', () => img.remove(), { once: true });
    img.src = urlImagenTema(temaId);
    el.append(img);
    if (img.complete && img.naturalWidth > 0) img.classList.add('lista');
  }
  return el;
}
