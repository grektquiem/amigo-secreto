// Motivos navideños: un motivo por participante, repartido por nombre de usuario (no hay campo en la base).
// Los colores de cada motivo viven en css/motivos.css bajo [data-motivo="id"]. Sin imports ni acceso al DOM al cargar
// (se puede probar en Node). Los participantes nunca ven el nombre del motivo: solo el administrador.

export const MOTIVO_DEFECTO = 'sobrio';

export const MOTIVOS = [
  { id: 'estrella', nombre: 'Estrella', color: 'dorado' },
  { id: 'adviento', nombre: 'Corona de adviento', color: 'violeta' },
  { id: 'paloma', nombre: 'Paloma', color: 'plata' },
  { id: 'tren', nombre: 'Tren', color: 'ámbar' },
  { id: 'bola-de-nieve', nombre: 'Bola de nieve', color: 'azul hielo' },
  { id: 'reno', nombre: 'Reno', color: 'cobre' },
  { id: 'trineo', nombre: 'Trineo', color: 'rojo' },
  { id: 'arbol', nombre: 'Árbol', color: 'verde' },
  { id: 'jengibre', nombre: 'Casita de jengibre', color: 'rosado' },
  { id: MOTIVO_DEFECTO, nombre: 'Sobrio (por defecto)', color: 'piedra' },
];

// username -> id del motivo
const MOTIVO_POR_USUARIO = {
  abraham_navidad: 'estrella',
  ceci_navidad: 'adviento',
  paz_navidad: 'paloma',
  rodri_navidad: 'tren',
  xio_navidad: 'bola-de-nieve',
  martin_navidad: 'reno',
  gonza_navidad: 'trineo',
  karin_navidad: 'arbol',
  minikarin_navidad: 'jengibre',
};

/** Solo para el modo demostración (?demo=1): agrega usuarios inventados al mapa. */
export function registrarMotivos(extra) { Object.assign(MOTIVO_POR_USUARIO, extra); }

export const motivoValido = (id) => MOTIVOS.some((m) => m.id === id);
export const motivoDe = (username) => {
  const id = MOTIVO_POR_USUARIO[username];
  return id && motivoValido(id) ? id : MOTIVO_DEFECTO;
};
export const motivoPorId = (id) => MOTIVOS.find((m) => m.id === id) || MOTIVOS[MOTIVOS.length - 1];

// ---- Imágenes ---------------------------------------------------------------------------------------------------
// Listas explícitas de lo que EXISTE en el repositorio (nunca se piden archivos que no están: cero 404). Un motivo que no
// esté en la lista muestra la inicial sobre su color (carta), un degradado (banner) o el degradado nocturno (fondo).
// Al agregar una pintura, suba el .webp a img/ y agregue su id aquí; si reemplaza una imagen, suba VERSION_IMAGENES.
// Las miniaturas (-mini.webp) no se usan: la colección carga las cartas completas (nítidas en pantallas densas).
//   img/cartas/<id>.webp (600x800)  ·  img/cartas/<id>-mini.webp (opcional, 240x320)  ·  img/banners/<id>.webp (1600x900)
//   img/fondo/fondo.webp (1920x1080), fondo-1280.webp (1280x720), fondo-movil.webp (1080x1920)
export const CARTAS_CON_IMAGEN = new Set(['estrella', 'adviento', 'paloma', 'tren', 'bola-de-nieve', 'reno', 'trineo', 'arbol', 'jengibre']);
export const MINIS_CON_IMAGEN = new Set([]);
export const BANNERS_CON_IMAGEN = new Set(['estrella', 'adviento', 'paloma', 'tren', 'bola-de-nieve', 'reno', 'trineo', 'arbol', 'jengibre']);
export const FONDO_CON_IMAGEN = true;
export const VERSION_IMAGENES = 1;

/** Ilustración de la carta (o su miniatura). null si ese motivo no tiene. */
export const urlCarta = (motivo, mini = false) => {
  if (!CARTAS_CON_IMAGEN.has(motivo)) return null;
  const usarMini = mini && MINIS_CON_IMAGEN.has(motivo);
  return `img/cartas/${motivo}${usarMini ? '-mini' : ''}.webp?v=${VERSION_IMAGENES}`;
};
export const urlBanner = (motivo) => (BANNERS_CON_IMAGEN.has(motivo) ? `img/banners/${motivo}.webp?v=${VERSION_IMAGENES}` : null);
/** Archivo de fondo según el ancho de la pantalla (null si no hay fondo pintado). */
export const urlFondo = (ancho) => {
  if (!FONDO_CON_IMAGEN) return null;
  const archivo = ancho >= 1281 ? 'fondo.webp' : ancho >= 768 ? 'fondo-1280.webp' : 'fondo-movil.webp';
  return `img/fondo/${archivo}?v=${VERSION_IMAGENES}`;
};

export const inicial = (nombre) => (String(nombre || '?').trim()[0] || '?').toUpperCase();
