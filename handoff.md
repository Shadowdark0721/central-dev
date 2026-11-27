# Handoff

## Objetivo

Presets de botones sin flag: en `/mod mute`, omitir `duracion` abre los botones 1h / 1d / 7d, y pasar `duracion` mutea directo. Ademas, encuestas y sorteos comparten el parser de duraciones.

## Estado actual

- `/mod mute usuario:@X` sin `duracion` responde un efimero "Cuanto tiempo silencias a @X? Razon: ..." con tres botones: `1 hora` (60), `1 dia` (1440), `7 dias` (10080). El click aplica el timeout, revalida el rol de mute y borra los botones.
- `/mod mute usuario:@X duracion:2h` aplica directo sin mostrar botones. `duracion:basura` sigue devolviendo `DURATION_HELP` sin tocar a nadie.
- El flag `presets` se elimino del builder; la descripcion de `duracion` ahora dice "si la omites, elegis con botones".
- `avisar` (boolean, default si) sigue en `/mod mute` y `/mod mute-varios`; con `false` no se manda DM y el AuditLog guarda `notified: false`.
- Contexto del boton: `ModerationService.pendingMutePresets` (Map en memoria, TTL 10 min, tope 512) guarda razon y `avisar` por `guildId:actorId:targetId`; customId `mod-mute-preset:<minutos>:<userId>:<avisar 1|0>`, despachado en `apps/bot/src/events/index.ts` antes de `mod-action:`.
- `/encuesta` y `/sorteo crear` usan `parseDurationMinutes` de `apps/bot/src/util/duration.ts` (se borraron sus parsers locales `m/h/d`); el sorteo exige minimo 1 minuto.
- `pnpm --filter @central-dev/bot build` limpio (exit 0). Sin pruebas reales de click ni de mute en Discord.

## Archivos de la fase

- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/modules/moderation/ModerationService.ts`
- `apps/bot/src/commands/community.ts`
- `apps/bot/src/commands/retention.ts`
- `apps/bot/src/events/index.ts`
- `memory.md`

## Intentos fallidos

- Ninguno pendiente. Historial: el primer replace de `mute-varios` fallo por un ancla con `addIntegerOption` cuando ya era `addStringOption`.

## Siguiente paso unico

- Probar en el guild de pruebas `/mod mute usuario:@X razon:test` sin duracion y click en `1 dia`; despues `/mod mute usuario:@X duracion:1h avisar:false` para confirmar que aplica directo y no llega DM.
