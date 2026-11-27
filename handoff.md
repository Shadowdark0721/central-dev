# Handoff

## Objetivo

Exponer `avisar` en `/mod ban`: el servicio ya lo aceptaba pero el slash nunca lo mandaba, asi que el DM al baneado salia siempre.

## Estado actual

- `/mod ban` tiene la opcion booleana `avisar` (default si); `runAction` la lee y la pasa como septimo argumento de `moderationService.ban`. `OwnerChatModerationService` sigue con el default, no se toco.
- Revisado el resto de los comandos: `kick`, `warn`, `purge` y `muteGlobal` no tienen parametro de notificacion en el servicio, asi que `ban` era el unico caso con la opcion sin exponer.
- Sigue vigente la fase anterior: `dias` acotado a 0-7, presets por token con customId `mod-mute-preset:<minutos>:<token>`, y `TempBanService` con reconcile de una sola pasada.
- `pnpm --filter @central-dev/bot build` limpio (exit 0). Nada probado en Discord.

## Archivos de la fase

- `apps/bot/src/commands/moderation.ts`
- `memory.md`

## Intentos fallidos

- Ninguno.

## Siguiente paso unico

- Probar en el guild de pruebas `/mod ban usuario:@X duracion:2m avisar:False` y confirmar que no llega DM y que el `MOD_BAN` queda con `notified: false`.
