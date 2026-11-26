# Handoff

## Objetivo

Arreglar las duraciones de moderacion en Central Dev: `/mod mute` solo aceptaba minutos (integer), sin horas ni dias. Ahora todos los comandos de silencio aceptan duraciones flexibles y muestran el tiempo en formato legible.

## Estado actual

- Nuevo util `apps/bot/src/util/duration.ts`:
  - `parseDurationMinutes(raw)`: acepta `30m`, `2h`, `7d`, `1h30m`, `2 horas`, `1 dia 2 horas`, `1 semana`; un numero solo se toma como minutos; devuelve `null` si no entiende el texto.
  - `formatDuration(minutes)`: devuelve `1 h 30 min`, `2 d`, `45 min`, `1 min`.
- Opcion `duracion` cambiada de integer a string en `/mod mute`, `/mod mute-varios`, `/mod mute-global` y `/mod forcemute aplicar`. Descripcion nueva: "Duracion: 30m, 2h, 7d, 1h30m (sin unidad = minutos)". Default 60 min, tope 28 dias (limite de Discord).
- Helper `readDurationMinutes` + `DURATION_HELP` en `apps/bot/src/commands/moderation.ts`: si la duracion es invalida responde con el formato permitido y no ejecuta nada (en forcemute, `editReply` porque ya hizo defer).
- Mensajes humanizados con `formatDuration` en `ModerationService` (mute, muteMany, muteGlobal, embed del log, DM al usuario), `ForcedMuteService.force` y `OwnerChatModerationService` (chat del dueno).
- El modal del menu contextual "Moderar" ahora pide `Duracion (30m, 2h, 7d)` con valor inicial `1h` y parsea con el mismo util.
- El chat del dueno acepta `mutealo por 2h`, `por 1d`, `por 30m` (antes solo `por 60` minutos).
- `pnpm --filter @central-dev/bot build` compila limpio (exit 0).
- Parser probado con node sobre `apps/bot/dist/util/duration.js`: 12 casos OK (incluye `basura` y `10 mar` -> null) y formato `1 h 30 min | 1 h | 1 d | 28 d | 1 min`.

## Archivos de la fase

- `apps/bot/src/util/duration.ts` (nuevo)
- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/modules/moderation/ModerationService.ts`
- `apps/bot/src/modules/moderation/ForcedMuteService.ts`
- `apps/bot/src/modules/moderation/OwnerChatModerationService.ts`
- `memory.md`

## Intentos fallidos

- Ninguno en esta fase. Ojo: `community.ts` y `retention.ts` tienen parsers locales que solo aceptan `m/h/d`; se dejaron como estaban para no ampliar el cambio.

## Siguiente paso unico

- Tras el deploy de Render (registra comandos al arrancar), probar en Discord: `/mod mute usuario:@X duracion:2h`, `/mod mute usuario:@X duracion:7d`, `/mod mute-global duracion:1h30m` en canal de pruebas, y confirmar que `duracion:basura` responde con el mensaje de formato.
