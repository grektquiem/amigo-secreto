// Catálogo de temáticas. Los colores y estilos viven en css/temas.css bajo [data-tema="id"].
// Aquí solo está la lista, la fuente de Google Fonts y utilidades de color/avatar.
// Sin imports ni acceso al DOM al cargar el módulo (se puede probar en Node).

export const TEMA_DEFECTO = 'minimal-oscuro';

export const TEMAS = [
  // --- Temáticas de los amigos (solo colores, tipografías y fondos CSS) ---
  {
    id: 'percy-jackson',
    nombre: 'Percy Jackson',
    descripcion: 'Azul mar Egeo, naranja de campamento y dorado.',
    fuentes: 'family=Cinzel:wght@600;800&family=Lato:wght@400;700',
  },
  {
    id: 'friends',
    nombre: 'Friends',
    descripcion: 'Morado, marco amarillo y puntos de colores.',
    fuentes: 'family=Patrick+Hand&family=Nunito:wght@400;600;800',
  },
  {
    id: 'one-piece',
    nombre: 'One Piece',
    descripcion: 'Océano, pergamino de mapa y ruta punteada.',
    fuentes: 'family=Pirata+One&family=Lora:wght@400;600;700',
  },
  {
    id: 'cobreloa',
    nombre: 'Cobreloa',
    descripcion: 'Naranja y blanco, tierra del desierto y cancha.',
    fuentes: 'family=Oswald:wght@500;700&family=Roboto:wght@400;500;700',
  },
  {
    id: 'stephen-king',
    nombre: 'Stephen King · La Torre Oscura',
    descripcion: 'Atardecer carmesí, torre negra, rosas y desierto.',
    fuentes: 'family=Rye&family=Source+Sans+3:wght@400;600;700',
  },
  {
    id: 'hot-wheels',
    nombre: 'Hot Wheels',
    descripcion: 'Pista naranja, llamas y bandera a cuadros.',
    fuentes: 'family=Racing+Sans+One&family=Barlow:wght@400;600;700',
  },
  // --- Temáticas genéricas ---
  {
    id: 'espacio',
    nombre: 'Espacio',
    descripcion: 'Cielo nocturno con estrellas y nebulosas.',
    fuentes: 'family=Orbitron:wght@600;800&family=Exo+2:wght@400;600;700',
  },
  {
    id: 'oceano',
    nombre: 'Océano',
    descripcion: 'Aguas turquesa, olas y burbujas suaves.',
    fuentes: 'family=Quicksand:wght@500;600;700',
  },
  {
    id: 'bosque',
    nombre: 'Bosque',
    descripcion: 'Verdes profundos y detalles de madera.',
    fuentes: 'family=Merriweather:wght@400;700;900',
  },
  {
    id: 'neon',
    nombre: 'Neón gamer',
    descripcion: 'Rejilla oscura con luces neón.',
    fuentes: 'family=Audiowide&family=Rajdhani:wght@500;600;700',
  },
  {
    id: 'retro80',
    nombre: 'Retro 80',
    descripcion: 'Atardecer sintético y sombras duras.',
    fuentes: 'family=Righteous&family=Poppins:wght@400;600;700',
  },
  {
    id: 'pastel',
    nombre: 'Pastel',
    descripcion: 'Colores suaves, redondeados y alegres.',
    fuentes: 'family=Baloo+2:wght@600;800&family=Nunito:wght@400;600;800',
  },
  {
    id: 'fuego',
    nombre: 'Fuego',
    descripcion: 'Brasas, naranjas intensos y bordes calientes.',
    fuentes: 'family=Bebas+Neue&family=Barlow:wght@400;600;700',
  },
  {
    id: 'minimal-oscuro',
    nombre: 'Minimal oscuro',
    descripcion: 'Sobrio, plano y de alto contraste.',
    fuentes: 'family=Inter:wght@400;600;700',
  },
];

export const temaValido = (id) => TEMAS.some((t) => t.id === id);
export const temaPorId = (id) => TEMAS.find((t) => t.id === id) || TEMAS[TEMAS.length - 1];

/** Pone data-tema en un elemento (html para toda la página, o una tarjeta). */
export function aplicarTema(el, id) {
  el.setAttribute('data-tema', temaValido(id) ? id : TEMA_DEFECTO);
}

const fuentesCargadas = new Set();

/** Carga la fuente de Google Fonts de una temática (una sola vez). */
export function cargarFuente(id) {
  if (!temaValido(id) || fuentesCargadas.has(id) || typeof document === 'undefined') return;
  fuentesCargadas.add(id);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${temaPorId(id).fuentes}&display=swap`;
  document.head.append(link);
}

// ---- Color y avatar -------------------------------------------------------

export const PALETA = [
  '#e5484d', '#f76b15', '#f5b301', '#46a758', '#12a594', '#0091ff',
  '#6c8cff', '#8e4ec6', '#d6409f', '#ff8fb8', '#8b8d98', '#2f3640',
];

export const COLOR_DEFECTO = '#6c8cff';

// Color base del arte de cada temática (el mismo --arte-base de css/temas.css, distinto en cada una). Se usa como color del avatar
// cuando la persona aún no eligió color propio (ruleta, avatares pequeños).
export const ACENTO_TEMA = {
  'percy-jackson': '#0a5f7a',
  'friends': '#7a3fb5',
  'one-piece': '#f2c94c',
  'cobreloa': '#f76b15',
  'stephen-king': '#c1121f',
  'hot-wheels': '#1746d6',
  'espacio': '#1c2457',
  'oceano': '#2ec4d6',
  'bosque': '#276b3f',
  'neon': '#b6ff00',
  'retro80': '#e0457b',
  'pastel': '#9be3c4',
  'fuego': '#a33a00',
  'minimal-oscuro': '#4a5160',
};

/** Sin foto, y sin color propio (primer ingreso pendiente o color por defecto): el arte usa la temática. */
export const usaArteTema = (p, hayFoto = false) =>
  !hayFoto && (p.setup_done === false || !colorValido(p.avatar_color)
    || p.avatar_color.toLowerCase() === COLOR_DEFECTO);

// Temáticas con ilustración para la carta (img/cartas/<id>.webp y <id>-mini.webp). Lista fija: sin sondas ni 404.
// Se cambia VERSION_CARTAS al reemplazar una imagen para romper la caché.
export const TEMAS_CON_CARTA = new Set(['percy-jackson', 'friends', 'one-piece', 'cobreloa', 'stephen-king', 'hot-wheels']);
const VERSION_CARTAS = 1;

// Dónde queda el motivo en cada ilustración (object-position "x y"): el área de arte de la carta es más ancha que 3:4,
// así que se recorta arriba/abajo y lo que importa es la posición vertical.
export const POSICION_CARTA = {
  'percy-jackson': '50% 55%', friends: '50% 55%', 'one-piece': '60% 80%', cobreloa: '35% 70%',
  'stephen-king': '50% 55%', 'hot-wheels': '50% 55%',
};

/** Ilustración de la temática para la carta (o la miniatura, para la ruleta). null si la temática no tiene. */
export const urlCarta = (tema, mini = false) => (TEMAS_CON_CARTA.has(tema)
  ? `img/cartas/${tema}${mini ? '-mini' : ''}.webp?v=${VERSION_CARTAS}` : null);

/** La carta muestra la ilustración: sin foto, sin color propio y con temática ilustrada. */
export const usaCartaIlustrada = (p, hayFoto = false) => usaArteTema(p, hayFoto) && TEMAS_CON_CARTA.has(p.tema);

/** Color con el que se dibuja el avatar de esta persona. */
export const colorEfectivo = (p, hayFoto = false) =>
  usaArteTema(p, hayFoto) ? (ACENTO_TEMA[p.tema] || COLOR_DEFECTO) : p.avatar_color;

export const colorValido = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);

/** Negro o blanco, el que mejor se lee sobre el color dado. */
export function tintaSobre(hex) {
  if (!colorValido(hex)) return '#ffffff';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminancia > 0.4 ? '#111111' : '#ffffff';
}

export const inicial = (nombre) => (String(nombre || '?').trim()[0] || '?').toUpperCase();
