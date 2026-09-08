# Handoff

## Objetivo
Comando `/foro-aviso` para avisar al dueno de un foro y eliminarlo si no responde a tiempo.

## Estado actual
### Funciona
- Schema `ForumDeleteWarning` + enum en SQLite local y Postgres prod.
- Servicio, slash, boton cancelar, cancelacion por mensaje del dueno, sweep 15s.
- Typecheck limpio en bot/api/web/db/shared.

### No funciona
- Nada conocido en codigo. Falta prueba real en Discord tras el deploy.

### Sin probar
- `/foro-aviso iniciar` con plazos cortos, respuesta del dueno, cancel staff, borrado al vencer.

## Archivos en vuelo
- Listos para commit/push de esta fase.

## Cambios de sesion
- `packages/db/prisma/schema.prisma` + `schema.postgres.prisma` — modelo/enum/relacion.
- `apps/bot/src/modules/moderation/ForumDeleteWarningService.ts` — logica.
- `apps/bot/src/commands/foroAviso.ts` — slash.
- Wire en `services.ts`, `commands/index.ts`, `commandPermissions.ts`, `events/index.ts`, `boot.ts`.
- `scripts/apply-forum-delete-warning-prod.mjs` — SQL prod (ya aplicado, HTTP 201).
- `memory.md` — decision estable.

## Intentos fallidos
- Campo `forumDeleteWarnings` duplicado en Guild al primer StrReplace; corregido.
- `selected.isThread()` no existe en canal resuelto de slash; se usa `ChannelType` + `channels.fetch`.

## Siguiente paso
Probar en Discord (tests o prod tras deploy): iniciar con 30s, responder como dueno, cancelar como staff, dejar vencer.
