# Handoff

## Objetivo
Mensaje opcional en `/mod molestar`: ping solo, o ping + texto.

## Estado actual
### Funciona
- Ghost ping base pusheado `ecb7af3` (deploy pudo quedar a medias porque se interrumpio el wait).

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.

### Sin probar
- Opcion `mensaje` en `/mod molestar activar` (no obligatoria). Codigo local, **no pusheado**. Columna `GhostPing.content` ya en SQLite y prod.

## Archivos en vuelo
- `apps/bot/src/modules/moderation/GhostPingService.ts`
- `apps/bot/src/commands/moderation.ts`
- `packages/db/prisma/schema.prisma`
- `packages/db/prisma/schema.postgres.prisma`
- `packages/db/prisma/migrations/20260818020000_ghost_ping_content/migration.sql`
- `packages/db/prisma/migrations-postgres/20260818020000_ghost_ping_content/migration.sql`

## Cambios de sesion
- `mensaje` string opcional (max 1800). Sin texto = solo `<@user>`. Con texto = `<@user> texto`.
- Intervalo sigue en 1250ms.

## Intentos fallidos
- Ninguno.

## Siguiente paso
Commit+push y probar `/mod molestar activar` con y sin `mensaje`.
