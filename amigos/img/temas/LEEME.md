# Imágenes de banner por tema

Los banners de las seis temáticas con imagen son ilustraciones pintadas generadas por el usuario con Gemini (los originales `.jpeg` van en `nuevos/` y no se suben). Si pones aquí una imagen con el id de un tema, la página de ese amigo y su "Mi lista" la usan como banner de portada. Si no hay imagen, se ve el banner dibujado con SVG y CSS en los colores del tema. Nada se rompe si falta.

## Nombres de archivo

El nombre es el id del tema, con extensión `.webp`. Solo las temáticas listadas en `TEMAS_CON_IMAGEN` (`js/dibujos.js`) usan imagen: hoy percy-jackson, friends, one-piece, cobreloa, stephen-king y hot-wheels. Las demás usan el dibujo SVG, sin pedir archivo. Si reemplazas una imagen, sube `VERSION_IMAGENES` en `js/dibujos.js` para romper la caché. Ids:

- `espacio`
- `oceano`
- `bosque`
- `neon`
- `retro80`
- `pastel`
- `fuego`
- `minimal-oscuro`
- `percy-jackson`
- `friends`
- `one-piece`
- `cobreloa`
- `stephen-king`
- `hot-wheels`

Ejemplo: `one-piece.webp` o `one-piece.jpg`.

## Recomendaciones

- Tamaño: 1600 x 900 px (16:9, sin recortar). El recorte lo hace el CSS con `object-position` por tema (`.banner-foto` en `css/amigos.css`): en escritorio el banner es más ancho que 16:9 y se recorta arriba y abajo.
- Peso: menos de 300 KB por imagen (mejor en `.webp`).
- El título del banner va arriba a la izquierda sobre un velo oscuro suave; evita poner texto en esa zona de la imagen.
- Tras subir o cambiar una imagen, recarga la página con Ctrl+F5.

## Permisos

Usa solo imágenes que tengas permiso de usar (propias, con licencia o libres). Este proyecto no trae ninguna imagen de series, películas o marcas.
