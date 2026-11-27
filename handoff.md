# Handoff

## Objetivo

Poner `min`/`max` a `dias` en `/mod ban` y limpiar con ojos frescos `TempBanService` y el refactor de presets a token.

## Estado actual

- `/mod ban dias:` ahora es `setMinValue(0).setMaxValue(7)`, asi Discord no rechaza `deleteMessageSeconds` por pasar la ventana de 7 dias.
- Presets simplificados: el customId es `mod-mute-preset:<minutos>:<token>` (se fue el flag `avisar`, ya viaja en el contexto) y `buildMutePresetRow(token)` recibe un solo argumento. `rememberMutePreset(actorId, targetIds, reason, notify)` ya no guarda `guildId`, purga tokens vencidos en cada alta en vez de vaciar todo el Map al pasar 512, y genera el token inline con `Math.random`.
- `takeMutePreset(token, actorId)` valida antes de borrar: si alguien que no ejecuto el comando toca el boton, el token del dueño sigue vivo.
- `TempBanService`: se borraron `stop`, `cancel` y `list` (nadie los usaba), `reconcile` quedo en un solo recorrido sobre `AuditLog` ordenado desc (los `MOD_TEMP_BAN_END` aparecen antes que su ban, asi se descartan sin la segunda pasada), y `lift` distingue "no estaba baneado" (10026, escribe el END con `lifted: false`) de un error transitorio (reencola y reintenta al proximo sweep).
- `pnpm --filter @central-dev/bot build` limpio (exit 0). Nada probado en Discord.

## Archivos de la fase

- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/modules/moderation/ModerationService.ts`
- `apps/bot/src/modules/moderation/TempBanService.ts`
- `memory.md`

## Intentos fallidos

- Ninguno. Sigue en pie la decision de no crear tabla Prisma: el build de Render no corre migraciones.

## Siguiente paso unico

- Probar en el guild de pruebas `/mod ban usuario:@X duracion:2m dias:1` (debe aceptar `dias` sin rebote) y confirmar que a los 2-3 minutos el usuario esta desbaneado con `MOD_TEMP_BAN_END` en `AuditLog`.
