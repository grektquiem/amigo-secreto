---
titulo: Estado de la app Amigos
tipo: estado
descripcion: Qué está construido y probado de Amigos y qué falta para publicarla (SQL sin ejecutar, función sin desplegar, sin commit)
estado: reciente
valido_hasta: 2027-01-15
tags: [amigos, despliegue]
alias: [pendientes amigos, publicar amigos]
---
Al 2026-12-14:

- Hecho: la app en `amigos/` con demo (`?demo=1`, clave `demo`), los SQL en `supabase/amigos/` (01 esquema, 02 usuarios, 03 pruebas del sorteo), `supabase/04_aislar_navidad.sql` y `supabase/functions/login-amigos/`. Los pasos están en `amigos/LEEME.md`.
- Hay 14 temáticas: 6 de los amigos (percy-jackson, friends, one-piece, cobreloa, stephen-king, hot-wheels) y 8 genéricas.
- Probado: las pruebas JS de la ruleta y del sorteo, y la demo en el navegador (temáticas, panel, admin, ruleta ≤ 5 s). Reviewer revisó la seguridad y se corrigió la carrera entre revelar y rehacer.
- **Sin probar:** ningún SQL se ha ejecutado en Supabase y la Edge Function no está desplegada. No hay commit.
- El globo rojo de stephen-king se movió a 92% 30% (fondo fixed) para que no tape la barra superior.

Contexto de las decisiones: [[app-amigos-arquitectura]].
