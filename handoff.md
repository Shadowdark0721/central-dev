# Handoff

## Objetivo

Segunda pasada de personalizacion de moderacion: presets de botones (1h, 1d, 7d) en `/mod mute`, opcion para avisar o no por DM, y que encuestas (`/encuesta crear`) y sorteos (`/sorteo crear`) usen el mismo parser de duraciones en vez de copias locales.

## Estado actual

- Presets de mute: `/mod mute usuario:@X presets:true` publica un mensaje efimero con botones `1 hora`, `1 dia`, `7 dias` (customId `mod-mute-preset:<minutos>:<userId>:<1|0>`). Al hacer click, `ModerationService.onMutePresetButton` revalida el rol de mute, aplica el timeout y borra los botones. La razon y el `avisar` del comando se guardan 10 minutos en `ModerationService.pendingMutePresets` (Map en memoria, se limpia si pasa de 512 entradas); si se perdio el contexto, aplica con "Sin razon" y el flag de aviso del customId.
- Despacho del boton en `apps/bot/src/events/index.ts`, antes del bloque `mod-action:`.
- `avisar` (boolean, default si) en `/mod mute` y `/mod mute-varios`. `ModerationService.mute(..., notify = true)` y `muteMany(..., notify = true)` solo mandan DM si es true; el `AuditLog` de mutear guarda `notified`.
- Encuestas: `community.ts` ya no tiene `parseDuration` local; usa `parseDurationMinutes`, acepta `1h30m`, `2 dias`, etc. Tope de la opcion subido a 32 caracteres.
- Sorteos: `retention.ts` tambien usa `parseDurationMinutes` y convierte a ms con minimo 1 minuto. Se borro su parser local `m/h/d`.
- `pnpm --filter @central-dev/bot build` compila limpio (exit 0).
- Nadie probo todavia el click de los botones ni un mute real en Discord.

## Archivos de la fase

- `apps/bot/src/modules/moderation/ModerationService.ts`
- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/commands/community.ts`
- `apps/bot/src/commands/retention.ts`
- `apps/bot/src/events/index.ts`
- `memory.md`

## Intentos fallidos

- Ninguno en esta fase. Nota: el primer replace de `mute-varios` fallo porque el ancla decia `addIntegerOption` cuando ya era `addStringOption`; se corrigio leyendo el bloque real.

## Siguiente paso unico

- Tras el deploy de Render, probar en el guild de pruebas: `/mod mute usuario:@X presets:true razon:prueba` y click en `1 hora`; despues `/mod mute usuario:@X duracion:1h avisar:false` para confirmar que no llega DM; y `/encuesta crear duracion:90m` para validar el parser compartido.
