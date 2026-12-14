---
titulo: Estado de la app Amigos
tipo: estado
descripcion: Amigos publicada en GitHub Pages con su login en Supabase; qué se comprobó y qué falta probar con usuarios reales
estado: reciente
valido_hasta: 2027-01-15
tags: [amigos, despliegue]
alias: [pendientes amigos, publicar amigos]
---
Al 2026-12-14:

- Publicada: https://grektquiem.github.io/amigo-secreto/amigos/ (PR grektquiem/amigo-secreto#1 unido a main). Ojo: el repo se llama `amigo-secreto`, no `buzon-navidad` como dice el README.
- El usuario corrió en Supabase 04 → 01 → 03 → 02 desde el SQL Editor y expuso el esquema `amigos` en Data API (sin tocar los toggles por tabla ni por función).
- `login-amigos` está desplegada con la CLI (`supabase functions deploy login-amigos --no-verify-jwt --use-api --yes`). En agente la CLI exige `--yes`. Probada: un usuario inventado da 401 invalid y un origen ajeno da 403. `ALLOWED_ORIGINS` ya existía y lo comparte con `login`.
- Trampa: crear la función desde el panel le pone un slug automático (`smart-handler`), y renombrarla no cambia la URL. Se borró.
- CLI de Supabase instalada con Scoop y la carpeta vinculada al proyecto `buzon-navidad`.
- **Falta comprobar:** login real con un usuario de verdad (solo el usuario tiene las claves), que los 7 perfiles se crearon, los ajustes de Auth (signup y anónimos apagados) y fijar la fecha del sorteo como admin.

Contexto de las decisiones: [[app-amigos-arquitectura]].
