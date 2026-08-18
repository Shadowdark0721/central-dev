# Handoff

## Objetivo
Soft mute / monitor: mientras esta activo, borrar automaticamente todos los mensajes de un usuario en cualquier canal, con comandos para activar, desactivar y listar.

## Estado actual
### Funciona
- `/mod limpiar` (fase anterior) en prod: push `3d80fc7`, slash sincronizado. El usuario ya lo uso (45 de 50 por ventana de 14 dias).

### No funciona
- Sweep de encuestas en prod: falta enum `PollStatus`.

### Sin probar
- `/mod monitor activar|desactivar|listar`. Codigo listo, **no pusheado**. El slash no existe en Discord hasta deploy + sync al boot.
- Que el delete automatico pegue en todos los canales (requiere Manage Messages del bot en esos canales).

## Archivos en vuelo
- `apps/bot/src/modules/moderation/MessageMonitorService.ts`
- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/events/index.ts`
- `apps/bot/src/services.ts`
- `apps/bot/src/boot.ts`
- `packages/db/prisma/schema.prisma`
- `packages/db/prisma/schema.postgres.prisma`
- `packages/db/prisma/migrations/20260818000000_message_monitor/migration.sql`
- `packages/db/prisma/migrations-postgres/20260818000000_message_monitor/migration.sql`

## Cambios de sesion
- Tabla `MessageMonitor` (guildId+userId unique, actorId). Aplicada en SQLite local (`db push`) y en prod Postgres (Management API; columnas verificadas).
- Servicio con cache en memoria, `start()` al boot.
- `MessageCreate` borra antes de actividad/XP/automod. `MessageUpdate` tambien borra.
- Comandos ephemeral, gate `isGuildAdmin`. No monitor al owner ni a uno mismo.
- Prisma client regenerado.

## Intentos fallidos
- Ninguno todavia; no se probo en Discord.

## Siguiente paso
Commit+push a main y, tras el deploy de Render, probar `/mod monitor activar` contra un usuario de prueba.
