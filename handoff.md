# Handoff

## Objetivo
Fase 2: economia, actividad y retencion no funcionaban en produccion y la experiencia era aburrida. Objetivo: encenderlas y convertirlas en algo social y visible. Fase 1 (red de reputacion) queda cerrada.

## Estado actual
### Funciona
- Fase 1 (reputacion): modelo, migraciones, servicio, comandos, API, dashboard y pagina publica. Verificado con 45/45 en el sim.
- Economia y retencion ahora existen en produccion: `ECONOMY_ENABLED=true` y `RETENTION_ENABLED=true` en `render.yaml` (antes `false`, por eso los ~25 comandos no se registraban en Discord). Se agrego `REPUTATION_ENABLED=true`.
- `CommunityFeedService` con avisos publicos de subida de nivel, logro, dia perfecto, hito de racha y jugada grande; token bucket 8/min por guild y dedupe 120s.
- Bug real arreglado: las subidas de nivel nunca se anunciaban si el guild no tenia roles de nivel configurados.
- `/perfil [usuario]`: tarjeta unificada (nivel, XP, ranking, cartera, racha, misiones, logros). Publica si consultas a otro, ephemeral si te consultas a vos.
- Typecheck limpio en shared, db, bot, api y web. Sim: comunidadviva 10/10, reputacion 45/45, economia 39/39, retencion 24/24.

### No funciona
- Nada conocido en codigo.

### Sin probar
- Nada de esto corrio en Discord real: ni `/perfil`, ni los avisos del feed, ni la economia ya encendida. Falta ver el deploy.
- El schema de reputacion NO esta aplicado en prod todavia (script listo, sin correr al momento de escribir esto).

## Archivos en vuelo
- Fase 2 lista para commit/push.

## Cambios de sesion (fase 2)
- `render.yaml` — flags de economia y retencion en true + `REPUTATION_ENABLED`.
- `apps/bot/src/modules/community/CommunityFeedService.ts` y `modules/community/feed.ts` (nuevos).
- `apps/bot/src/modules/levels/XpService.ts` — fix del anuncio de nivel + `progress()`.
- `apps/bot/src/modules/retention/AchievementService.ts` y `DailyQuestService.ts` — hooks del feed (logro y dia perfecto).
- `apps/bot/src/modules/activity/ActivityService.ts` — `announceStreakMilestone` en los dos loops de recalculo.
- `apps/bot/src/commands/perfil.ts` (nuevo), `commands/index.ts`, `services.ts`.
- `apps/web/src/pages/ActividadPage.tsx` — label "Canal de anuncios de la comunidad".
- `apps/bot/scripts/simulateFlow.ts` — seccion `comunidadviva` y filtros que ahora incluyen `setup`.
- `scripts/enable-community-prod.mjs` (nuevo).
- `memory.md`.

## Intentos fallidos
- `achievement.description` es `string | null` en Prisma: el feed lo tipaba `string` y rompia el build; ahora es nullable y se renderiza condicional.
- El assert del sim buscaba "Dia perfecto" contra el titulo real "Día perfecto" (tilde): fallaba por mi, no por el codigo.

## Notas de verificacion
- `pnpm sim` completo sigue fallando en `numeracion` ("segundo ticket numero 2"): es PREEXISTENTE, el limite `TICKET_OPEN_LIMIT_PER_USER = 1` (commit `f0b958d`) choca con esa seccion vieja que abre 3 tickets con el mismo opener.
- `pnpm sim` necesita `DOTENV_CONFIG_PATH=C:\Central Dev\.env`.
- Queda un dev server de Vite en `localhost:5173` de la fase anterior; matarlo si molesta.

## Siguiente paso
1. Confirmar en Discord tras el deploy: `/perfil`, una subida de nivel con el canal de anuncios puesto, un logro y una mision diaria completa.
2. Verificar que aparezcan `/economia`, `/coinflip`, `/sorteo`, `/misiones` y `/logros` en el picker de comandos.
3. Pendiente de producto (no hecho): reestructurar los 13 subcomandos de `/economia` en comandos top-level memorables, anuncio de jugada grande enganchado al `MinigameEngine`, premio semanal automatico del ranking y limpieza de comandos que no aportan retencion.
