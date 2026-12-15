# Loh' the rial · amigo secreto entre amigos

App aparte dentro del mismo repositorio y del mismo proyecto de Supabase que el Buzón de Navidad.
Se sirve en `https://grektquiem.github.io/amigo-secreto/amigos/`. La raíz del sitio es la portada «druu» y Navidad vive en `navidad/`; Amigos solo comparte con la raíz `js/config.js` y `js/ui.js`.

## Qué incluye

| Archivo | Para qué |
| --- | --- |
| `amigos/index.html`, `css/`, `js/` | La app (HTML + JS con módulos, sin build) |
| `amigos/js/demo.js` | Modo demostración con datos en memoria (`?demo=1`) |
| `supabase/04_aislar_navidad.sql` | Endurece Navidad para que un usuario de Amigos no lea sus datos |
| `supabase/amigos/01_esquema.sql` | Esquemas `amigos` y `amigos_private`, RLS, sorteo, Storage |
| `supabase/amigos/02_usuarios_ejemplo.sql` | Crea usuarios (ejemplo, hay que editarlo) |
| `supabase/amigos/03_pruebas_sorteo.sql` | Prueba del algoritmo de sorteo |
| `supabase/functions/login-amigos/index.ts` | Edge Function de login con bloqueo |

## Pasos (en este orden)

1. **Aislar Navidad primero (04).** En Supabase > SQL Editor ejecuta `supabase/04_aislar_navidad.sql`.
   Así, cuando existan usuarios de Amigos (que también son usuarios de Supabase Auth), no podrán leer
   `public.profiles`, `public.wishes` ni `public.settings`. Comprueba que Navidad sigue funcionando.
2. **Exponer el esquema.** Supabase > Settings > API > *Exposed schemas* > agrega `amigos` y guarda.
   (No expongas `amigos_private`.)
3. **Crear Amigos.** Ejecuta `supabase/amigos/01_esquema.sql` completo.
   Luego edita `supabase/amigos/02_usuarios_ejemplo.sql` (nombres y contraseñas base `CAMBIAR_...`)
   y ejecútalo. No subas ese archivo con contraseñas reales a GitHub.
   Opcional: ejecuta `03_pruebas_sorteo.sql`; al final debe aparecer el aviso
   `PRUEBAS DE SORTEO OK: 1000 de 1000 casos`.
4. **Publicar la Edge Function** (verificación JWT desactivada, igual que `login`):
   ```
   supabase functions deploy login-amigos --no-verify-jwt
   supabase secrets set ALLOWED_ORIGINS=https://grektquiem.github.io
   ```
   `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` los entrega Supabase solo. Si ya tienes `ALLOWED_ORIGINS`
   definido para la función de Navidad, los secretos son del proyecto: no hace falta repetirlo.
   La clave `service_role` nunca va en el frontend.
5. **Probar sin Supabase:** abre `amigos/index.html` con `?demo=1` desde un servidor local
   (desde la raíz del repo: `python -m http.server 8000` y luego
   `http://localhost:8000/amigos/?demo=1`). Usuarios: `admin` (no participa), `foster`, `cami`, `dani`, `kevin`, `rodri`,
   `jose`; clave `demo`. `jose` hace el primer ingreso (cambio de clave + avatar; la temática ya viene asignada). El sorteo se abre
   ~20 s después de abrir la página. Los datos viven en memoria: al recargar se reinician.
6. **Revertir:**
   - Amigos: `drop schema amigos cascade; drop schema amigos_private cascade;`, borrar el bucket
     `amigos-avatares` desde Storage (primero vaciarlo), borrar los usuarios `*@amigos.local` de
     Authentication, quitar `amigos` de *Exposed schemas*, borrar la función `login-amigos`
     y la carpeta `amigos/`.
   - Navidad: el bloque «REVERTIR» al final de `supabase/04_aislar_navidad.sql`.

## Cómo funciona (resumen)

- **Login:** usuario + contraseña → Edge Function `login-amigos` → `amigos.app_login_check`
  (bcrypt, 3 intentos fallidos = bloqueo de 5 min) → sesión de Supabase (clave de sesión `amigos-sesion`,
  distinta a la de Navidad). Emails internos `usuario@amigos.local`.
- **Primer ingreso:** cambio de contraseña obligatorio y luego elección de avatar. La temática la asigna el administrador (en `02_usuarios_ejemplo.sql`) y el usuario la ve solo como lectura.
- **Temáticas:** 14 (6 de los amigos: percy-jackson, friends, one-piece, cobreloa, stephen-king, hot-wheels, más 8 genéricas), definidas en `css/temas.css` bajo `[data-tema="id"]`. La página toma la del usuario;
  cada tarjeta del panel lleva la de su dueño.
- **Avatar:** color (paleta o selector) o foto. La foto se recorta en cuadrado, se achica a 256 px y se
  comprime a WebP/JPEG en el navegador (máx. 2 MB, JPG/PNG/WebP) y se sube a `amigos-avatares/<uid>/<uuid>.<ext>`.
- **Sorteo:** lo ejecuta el servidor, la primera vez que alguien pide su resultado después de `draw_at`
  (`amigos.app_mi_amigo_secreto()`), con `pg_advisory_xact_lock` para evitar carreras. Se baraja la lista de
  participantes y cada uno le da al siguiente del ciclo: nadie se saca a sí mismo y todos dan y reciben una vez.
  Limitación conocida: al ser un ciclo único, nunca salen parejas que se regalen mutuamente (con 3 o más personas).
  `amigos.assignments` no tiene permisos ni lectura para nadie (ni el admin): solo las funciones acceden.
  Quien tenga acceso al panel de Supabase (dueño del proyecto) sí podría verla en la base de datos.
- **Carrusel del sorteo:** una tira de cartas de los participantes (sin la propia) que pasa como un mazo y frena con
  easing hasta dejar bajo el foco la carta del amigo secreto que devolvió el servidor (`js/carrusel.js`, `DURACION_MS` =
  4,5 s, máximo 5 s; un tic de sonido por carta que cruza el centro). Después la carta se voltea, aparece su banner a pantalla
  completa, "Tu amigo secreto es…" y confeti fino. En visitas posteriores (el navegador guarda solo un «1», nunca a quién le
  tocó) se muestra el resultado ya resuelto, sin animación, con un botón para ver la animación otra vez. Con
  `prefers-reduced-motion` se salta la animación y se va directo a la revelación.
- **Administrador (`is_admin`, no participa: sin lista, sin sorteo propio, no da ni recibe):** fijar `draw_at`, `event_at`, `edit_lock_at` y monto;
  restablecer contraseña; desbloquear; cambiar temática/avatar de cualquiera; quitar fotos; moderar deseos;
  marcar participantes; rehacer el sorteo (solo si nadie reveló); ver quién ya reveló (sí/no),
  nunca quién le salió a quién. Crear usuarios se hace con SQL (`02_usuarios_ejemplo.sql`).
  Cambiar participantes o `draw_at` con el sorteo hecho exige rehacerlo primero.

## Diseño (mismo estilo que la portada druu)

- Nombre visible de la app: **Loh' the rial** (login, barra superior, título de la pestaña y dorso de las cartas). "Amigo secreto" sigue siendo el concepto del juego.
- Fondo violeta oscuro cálido (`#15101c` a `#1d1426`) con grano sutil; el login y el sorteo usan la pintura de fondo de la portada (`../portada/img/fondo*.webp`) oscurecida. Paneles de vidrio (fondo translúcido, borde fino y desenfoque leve), acento dorado `#d9b26a` y texto hueso `#efe4d2`. Botón principal dorado sobrio; secundario de vidrio.
- Tipografías de Google Fonts: Cormorant Garamond (títulos, números grandes y nombres de las cartas) e Inter (texto). Créditos en `CREDITOS.md`.
- La temática de cada persona ya no cambia la página: solo pone un **acento** (marco y línea fina de su carta, placa del nombre, color de respaldo del arte y un tinte leve del fondo) en `css/temas.css`. Las 14 temáticas comparten la misma estructura de carta.
- **Qué muestra el arte de una carta, por prioridad:** foto subida > ilustración de la temática (`TEMAS_CON_CARTA` en `js/temas.js`) > color propio con la inicial > color por defecto de la temática. Elegir un color propio no quita la ilustración; en Cuenta se avisa con una nota.
- `js/dibujos.js`: iconos de línea fina de Inicio, banners por temática (pintura; el dibujo SVG queda solo como respaldo si falta la imagen) y el fondo de pantalla completa de la revelación.
- `js/sonido.js`: sonidos sintetizados con WebAudio (sin archivos). Se activan tras el primer toque o clic. El botón del parlante en la barra superior los silencia y la preferencia se guarda en el navegador.
- `img/temas/`: banners por temática; instrucciones y nombres de archivo en `img/temas/LEEME.md`.
- Las tarjetas de bienvenida (sorteo, Mi lista, La colección) se muestran una vez y se recuerdan en el navegador.
- Con "reducir movimiento" activado en el dispositivo no hay arrastre con resorte, brillo animado, animación del sorteo ni confeti.

## Decisión sobre Storage

El bucket `amigos-avatares` es **público de lectura con nombres aleatorios (uuid)**. Motivo: las fotos se
muestran con `<img>`  sin pedir URLs firmadas ni renovar tokens; los
nombres no se pueden adivinar y solo los miembros pueden listar, subir o borrar (políticas
`amigos_avatares_*`). Cada usuario sube/borra solo en su carpeta `<uid>/`; el admin en cualquiera.
El bucket limita a 2 MB y a `image/jpeg`, `image/png`, `image/webp`. Si prefieres privacidad total,
habría que pasar a bucket privado y `createSignedUrls` (cambio en `js/api.js`, función `avatarUrl`).

## Antes de publicar

Orden de los SQL: **04 → 01 → 02 → (03 solo en un proyecto de prueba)**.

- Exponer el esquema `amigos` (Settings > API > *Exposed schemas*). No exponer `amigos_private`.
- Desplegar `login-amigos` con `--no-verify-jwt`, con `ALLOWED_ORIGINS=https://grektquiem.github.io`.
- En Authentication desactiva los registros públicos (*Allow new users to sign up*) y las sesiones anónimas
  (*Allow anonymous sign-ins*). Los usuarios solo se crean con `02_usuarios_ejemplo.sql`.
- Un participante agregado después de que alguien reveló su amigo secreto **no se puede incluir**: el sorteo
  no se puede rehacer una vez que hay revelados (y marcar participantes exige que no esté sorteado).
  Hay que decidir la lista completa antes de la fecha del sorteo.
- Las fotos borradas pueden seguir viéndose un tiempo por la caché del CDN de Supabase.
- El dueño del proyecto de Supabase puede ver `amigos.assignments` desde el panel de la base de datos
  (la app y el administrador de la app no pueden).
- La temática de cada persona la define el administrador; un participante no puede cambiarla por la API.

## Lo que no se pudo probar

- **Ningún SQL se ejecutó contra Supabase** (`04`, `01`, `02`, `03`): fueron escritos y revisados a mano,
  sin correr. Pueden aparecer errores de sintaxis o de permisos al ejecutarlos por primera vez.
  En particular: crear políticas sobre `storage.objects` desde el SQL Editor y la inserción en `storage.buckets`.
- La Edge Function `login-amigos` no se desplegó ni se ejecutó (en especial `.schema('amigos')` con el
  esquema recién expuesto).
- La subida real de fotos a Storage y el login real. En modo demo solo se probó la interfaz completa.
- El efecto de `04_aislar_navidad.sql` sobre la app de Navidad en producción (probar con una cuenta de Navidad).
- Funciones llamadas desde el navegador contra el esquema `amigos` (requieren que esté expuesto en la API).
- Probado solo en un navegador de escritorio con ancho de móvil; no en iOS/Android reales.
- Pequeño efecto lateral conocido: un usuario de Amigos que llame a `public.app_set_icon` desde la consola no
  cambia nada (no tiene perfil de Navidad) pero recibe «ok».
