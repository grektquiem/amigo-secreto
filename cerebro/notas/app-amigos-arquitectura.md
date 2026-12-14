---
titulo: App Amigos comparte el proyecto de Supabase con Navidad
tipo: decision
descripcion: Por qué Amigos vive en amigos/ y en el esquema amigos de la misma base, con login propio, temáticas por usuario y admin aparte
estado: reciente
tags: [amigos, supabase, arquitectura]
alias: [multi-app, amigo secreto amigos, temáticas por usuario]
---
Decidido con el usuario el 2026-12-14.

- Amigos es una app distinta del Buzón de Navidad (amigo secreto con sorteo programado y ruleta), no otra instancia. Por eso tiene su propio esquema `amigos` (+ `amigos_private`) en la misma base y su carpeta `amigos/` en el mismo sitio de GitHub Pages. Se descartó agregar `app_id` a las tablas de Navidad.
- Usuarios separados por app: correos internos `@amigos.local` frente a `@amigosecreto.local`. Hay un login propio, la Edge Function `login-amigos`.
- Cada participante tiene una temática asignada por el admin (no la elige al entrar). Su página usa su temática, y en el panel cada tarjeta lleva la temática de su dueño.
- El admin es un usuario aparte (`admin`), no participa y **no ve quién le salió a quién**, solo quién reveló.
- El sorteo es perezoso en el servidor, al primer llamado después de `draw_at`. Arma un ciclo único: con n≥3 nunca hay parejas que se regalen entre sí, y es intencional.
- Avatares: un color o una foto en el bucket público `amigos-avatares`, con nombres uuid. Sin emojis.
- `supabase/04_aislar_navidad.sql` es obligatorio antes de crear usuarios de Amigos: sin él, un usuario de Amigos puede leer Navidad.
- Quedó para después del 25-12-2026: una portada para elegir app con código de acceso y mover Navidad a su propio esquema.

Estado del despliegue: [[app-amigos-estado]].
