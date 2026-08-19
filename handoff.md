# Handoff

## Objetivo
Ping fantasma / molestar: mencionar y borrar en loop a un usuario hasta desactivar.

## Estado actual
### Funciona
- Monitor de borrar mensajes en prod (`965650d`), optimizado.

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.

### Sin probar
- `/mod molestar activar|desactivar|listar`. Codigo listo, **no pusheado**. Tabla `GhostPing` ya creada en SQLite local y en prod Postgres.

## Archivos en vuelo
- `apps/bot/src/modules/moderation/GhostPingService.ts`
- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/services.ts`
- `apps/bot/src/boot.ts`
- `packages/db/prisma/schema.prisma`
- `packages/db/prisma/schema.postgres.prisma`
- `packages/db/prisma/migrations/20260818010000_ghost_ping/migration.sql`
- `packages/db/prisma/migrations-postgres/20260818010000_ghost_ping/migration.sql`

## Cambios de sesion
- Loop cada 1250ms: send `<@user>` con mention + delete fire-and-forget. Canal opcional (default: el del comando).
- Persistencia `GhostPing`, cache + timers, `start()` al boot. Gate `isGuildAdmin`, ephemeral. No owner, no self, no bots.

## Intentos fallidos
- Ninguno; no se probo en Discord.

## Siguiente paso
Commit+push a main y probar `/mod molestar activar` en un canal que la victima pueda ver.
