# Handoff

## Objetivo
Acelerar el monitor: detectaba y borraba lento.

## Estado actual
### Funciona
- Monitor en prod (`4fb3118`) pero lento: esperaba el REST de `message.delete()` y chequeaba `deletable` (recorre permisos).

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.

### Sin probar
- Optimizacion local (no pusheada): delete disparado en el paquete `raw` de gateway, sin await y sin `deletable`. `MessageCreate` solo salta XP/actividad.

## Archivos en vuelo
- `apps/bot/src/modules/moderation/MessageMonitorService.ts`
- `apps/bot/src/events/index.ts`

## Cambios de sesion
- `silenceRaw` en `Events.Raw` (MESSAGE_CREATE/UPDATE) -> `rest.delete` fire-and-forget.
- Hot path: Set.has, cero Prisma, cero permisos.
- `MessageCreate` sincrono: si esta watched, return; no espera el delete.

## Intentos fallidos
- El await de `message.delete()` + `deletable` dejaba el mensaje visible el RTT completo a Discord.

## Siguiente paso
Commit+push y, tras el deploy, probar el monitor contra un usuario de prueba para ver si el borrado se siente inmediato.
