# 🎁 Buzón de Navidad

App web del amigo secreto familiar: cada persona arma su lista de hasta 3 deseos (título, link opcional y notas) y ve las listas de los demás.

- **Front:** HTML + CSS + JS vanilla, en GitHub Pages.
- **Back:** Supabase (Postgres + Auth + 1 Edge Function).
- **URL final:** `https://grektquiem.github.io/amigo-secreto/` (portada «rodruu» para elegir entre las dos apps)
  - Buzón de Navidad: `https://grektquiem.github.io/amigo-secreto/navidad/`
  - Amigos: `https://grektquiem.github.io/amigo-secreto/amigos/`

## Estructura del sitio

| Ruta | Qué es |
|---|---|
| `index.html`, `portada/` | Portada «rodruu» (sin login): enlaces a las dos apps |
| `navidad/` | Buzón de Navidad (`index.html`, `css/styles.css`, `js/app.js`, `api.js`, `snow.js`, `iconos.js`) |
| `amigos/` | App Amigos (ver `amigos/LEEME.md`) |
| `js/config.js`, `js/ui.js` | Compartidos por las dos apps (Navidad los importa como `../../js/…`, Amigos como `../../js/…`) |
| `supabase/` | Esquema SQL y Edge Function |

---

## Despliegue paso a paso

### 1. Crear el proyecto en Supabase
1. Entra a [supabase.com](https://supabase.com) › **New project**. Región: *South America (São Paulo)*.
2. Guarda la contraseña de la base de datos en un lugar seguro.

### 2. Crear tablas, seguridad y funciones
1. **SQL Editor › New query**.
2. Pega todo `supabase/01_esquema.sql` y presiona **Run**.

### 3. Crear los usuarios
1. Abre `supabase/02_usuarios.sql` y reemplaza cada `CAMBIAR_...` por la contraseña base de esa persona (mínimo 8 caracteres).
2. Pégalo en **SQL Editor** y presiona **Run**.
3. ⚠️ No subas a GitHub la versión con contraseñas reales. Deja los `CAMBIAR_...` en el repo.

| Persona | Usuario |
|---|---|
| Abraham | `abraham_navidad` |
| Ceci | `ceci_navidad` |
| Paz | `paz_navidad` |
| Rodri | `rodri_navidad` |
| Xio | `xio_navidad` |
| Martín | `martin_navidad` |
| Gonza | `gonza_navidad` |
| Karin | `karin_navidad` |
| Minikarin | `minikarin_navidad` |
| Administrador | `admin_navidad` |

### 4. Ajustes de Auth
**Authentication › Sign In / Providers**:
- **Allow new users to sign up:** ❌ desactivado (nadie puede crear cuentas).
- **Email provider:** ✅ activado (se usa internamente para crear la sesión; no se envían correos).

### 5. Subir la Edge Function `login`
**Opción A – desde el Dashboard (sin instalar nada):**
1. **Edge Functions › Deploy a new function › Via Editor**.
2. Nombre: `login`. Pega el contenido de `supabase/functions/login/index.ts`.
3. En la configuración de la función, **desactiva "Verify JWT"** (quien inicia sesión aún no tiene token).
4. **Edge Functions › Secrets › Add new secret**:
   `ALLOWED_ORIGINS` = `https://grektquiem.github.io,http://localhost:5500`

**Opción B – con la CLI:**
```bash
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
npx supabase secrets set ALLOWED_ORIGINS=https://grektquiem.github.io,http://localhost:5500
npx supabase functions deploy login --no-verify-jwt
```

### 6. Configurar el front
En `js/config.js` (compartido por ambas apps) pon tu **Project URL** y tu **anon / publishable key** (Project Settings › API Keys).
Esa clave es pública por diseño. **Nunca** pongas la `service_role` / `secret` key en el front.

### 7. Probar en local
Los módulos JS necesitan un servidor (no sirve abrir el archivo con doble clic):
- VS Code › extensión **Live Server** › *Go Live* (puerto 5500), o
- `npx serve -l 5500`

### 8. Publicar en GitHub Pages
```bash
git init && git add . && git commit -m "Sitio rodruu"
git branch -M main
git remote add origin https://github.com/grektquiem/amigo-secreto.git
git push -u origin main
```
En el repo: **Settings › Pages › Source: Deploy from a branch › `main` / `/ (root)`**.

### 9. Evitar que Supabase se pause
El plan gratis pausa el proyecto tras 7 días sin actividad. El workflow `.github/workflows/mantener-activo.yml` hace un ping cada 3 días.
En el repo: **Settings › Secrets and variables › Actions** › agrega `SUPABASE_URL` y `SUPABASE_KEY` (la anon/publishable).

---

## Cómo se usa
1. Cada persona entra con su usuario y la contraseña base.
2. La app obliga a cambiar la contraseña en el primer ingreso.
3. **Familia:** tarjetas con ícono, nombre y avance (✅ lista completa).
4. **Mi lista:** 3 espacios con título, link y notas. ↑ ↓ cambian la prioridad.
5. La edición se cierra el **23 de diciembre a las 00:00** (se puede editar hasta el martes 22).
6. **Admin (`admin_navidad`):** edita cualquier lista, restablece contraseñas y desbloquea usuarios.

### Cambiar fecha, monto o cierre
**Table Editor › settings**: `event_at`, `edit_lock_at`, `min_amount`.

### Cambiar un ícono o nombre
**Table Editor › profiles**: columnas `icon` y `display_name`.

---

## Seguridad implementada

| Riesgo | Cómo se resuelve |
|---|---|
| Fuerza bruta | 3 intentos fallidos ⇒ 5 min de bloqueo por usuario, controlado en la base de datos (atómico, con `FOR UPDATE`). También cuenta usuarios inexistentes, para no revelar cuáles existen. |
| Saltarse el bloqueo | La contraseña real está en `private.credentials` (bcrypt). La contraseña interna de Supabase Auth es aleatoria y nadie la conoce, así que llamar directo a la API de Auth no sirve. |
| SQL injection | supabase-js y PostgREST usan consultas parametrizadas. Las funciones SQL no arman SQL dinámico. |
| XSS | El contenido se inserta con `textContent`, nunca con `innerHTML`. CSP restrictiva en cada `index.html`. |
| Links maliciosos | Solo se aceptan `https://` (validado en el navegador y en la BD). Se abren con `rel="noopener noreferrer"`. |
| Editar listas ajenas | Row Level Security: solo el dueño (antes del cierre) o el admin. |
| Volverse admin | `profiles` no tiene permisos de escritura desde la API. |
| Contraseñas | bcrypt (costo 10), mínimo 8 caracteres, cambio obligatorio la primera vez. |
| Datos privados | El esquema `private` no se expone en la API. La app **no guarda quién le regala a quién**. |

**Cookies:** al ingresar se acepta una cookie esencial (`cookies_ok`). La sesión de Supabase se guarda en el almacenamiento local del navegador. No hay cookies de publicidad ni de seguimiento.
