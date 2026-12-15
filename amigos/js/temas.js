// Catálogo de temáticas. Los colores (solo como acento) viven en css/temas.css bajo [data-tema="id"].
// Aquí solo está la lista y utilidades de color/avatar. La tipografía es común a todas (ver amigos.css).
// Sin imports ni acceso al DOM al cargar el módulo (se puede probar en Node).

export const TEMA_DEFECTO = 'minimal-oscuro';

export const TEMAS = [
  // --- Temáticas de los amigos (solo colores, tipografías y fondos CSS) ---
  {
    id: 'percy-jackson',
    nombre: 'Percy Jackson',
    descripcion: 'Azul mar y dorado.',
  },
  {
    id: 'friends',
    nombre: 'Friends',
    descripcion: 'Morado y amarillo.',
  },
  {
    id: 'one-piece',
    nombre: 'One Piece',
    descripcion: 'Océano y amarillo paja.',
  },
  {
    id: 'cobreloa',
    nombre: 'Cobreloa',
    descripcion: 'Naranja del desierto.',
  },
  {
    id: 'stephen-king',
    nombre: 'Stephen King · La Torre Oscura',
    descripcion: 'Carmesí y torre negra.',
  },
  {
    id: 'hot-wheels',
    nombre: 'Hot Wheels',
    descripcion: 'Naranja y azul de pista.',
  },
  // --- Temáticas genéricas ---
  {
    id: 'espacio',
    nombre: 'Espacio',
    descripcion: 'Violeta nocturno.',
  },
  {
    id: 'oceano',
    nombre: 'Océano',
    descripcion: 'Turquesa profundo.',
  },
  {
    id: 'bosque',
    nombre: 'Bosque',
    descripcion: 'Verde bosque.',
  },
  {
    id: 'neon',
    nombre: 'Neón gamer',
    descripcion: 'Verde neón.',
  },
  {
    id: 'retro80',
    nombre: 'Retro 80',
    descripcion: 'Rosa sintético.',
  },
  {
    id: 'pastel',
    nombre: 'Pastel',
    descripcion: 'Rosa suave.',
  },
  {
    id: 'fuego',
    nombre: 'Fuego',
    descripcion: 'Naranja brasa.',
  },
  {
    id: 'minimal-oscuro',
    nombre: 'Minimal oscuro',
    descripcion: 'Gris sobrio.',
  },
];

export const temaValido = (id) => TEMAS.some((t) => t.id === id);
export const temaPorId = (id) => TEMAS.find((t) => t.id === id) || TEMAS[TEMAS.length - 1];

/** Pone data-tema en un elemento (html para toda la página, o una tarjeta). */
export function aplicarTema(el, id) {
  el.setAttribute('data-tema', temaValido(id) ? id : TEMA_DEFECTO);
}

// ---- Color y avatar -------------------------------------------------------

export const PALETA = [
  '#e5484d', '#f76b15', '#f5b301', '#46a758', '#12a594', '#0091ff',
  '#6c8cff', '#8e4ec6', '#d6409f', '#ff8fb8', '#8b8d98', '#2f3640',
];

export const COLOR_DEFECTO = '#6c8cff';

// Color base del arte de cada temática (el mismo --arte-base de css/temas.css, distinto en cada una). Se usa como color del avatar
// cuando la persona aún no eligió color propio (avatares pequeños).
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

/** Ilustración de la temática para la carta (o la miniatura, para el carrusel del sorteo). null si la temática no tiene. */
export const urlCarta = (tema, mini = false) => (TEMAS_CON_CARTA.has(tema)
  ? `img/cartas/${tema}${mini ? '-mini' : ''}.webp?v=${VERSION_CARTAS}` : null);

/**
 * Qué muestra el arte de la carta, por prioridad: foto subida > ilustración de la temática > color propio con inicial >
 * color por defecto de la temática. Ésta es la regla de la ilustración: con foto no se usa, con color propio SÍ se usa.
 */
export const usaCartaIlustrada = (p, hayFoto = false) => !hayFoto && TEMAS_CON_CARTA.has(p.tema);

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
