# Handoff

## Objetivo

Emparejar presets de mute en `/mod mute-varios` y sumar `/mod ban duracion:<tiempo>` con desbaneo automatico, sin tocar el schema Prisma.

## Estado actual

- `/mod mute` y `/mod mute-varios` sin `duracion` publican un efimero con botones `1 hora` (60), `1 dia` (1440), `7 dias` (10080) y aplican el mute recien al click. Con `duracion` explicita mutean directo. `duracion:basura` devuelve `DURATION_HELP` sin tocar a nadie.
- Presets ahora usan token: customId `mod-mute-preset:<minutos>:<token>:<avisar 1|0>` y `ModerationService.pendingMutePresets` (TTL 10 min, tope 512) guarda guild, actor, lista de targets, razon y `avisar`. Un target llama `mute`, varios llaman `muteMany`. Si el token vencio: "El mensaje vencio. Repeti /mod mute.".
- `/mod ban` suma `duracion` opcional (string, tope 365 dias) ademas de `razon` y `dias`. Sin duracion = ban permanente; con duracion = temporal, el mensaje devuelve `<t:...:R>`.
- `ModerationService.ban` acepta `(guild, actor, targetId, reason, deleteDays, durationMinutes, notify)`, manda el DM antes de banear, escribe `MOD_BAN` con `durationMinutes`/`expiresAt`/`notified` y agenda en `tempBanService`. Si `guild.bans.create` falla ahora devuelve mensaje de permisos en vez de explotar.
- `apps/bot/src/modules/moderation/TempBanService.ts` (nuevo): sweep cada 60 s, `reconcile()` al arrancar desde `AuditLog` (`MOD_BAN` recientes con `durationMinutes`, descartando los que tienen `MOD_TEMP_BAN_END` posterior), no desbanea si hay un `MOD_BAN` mas nuevo para ese usuario, y escribe `MOD_TEMP_BAN_END` con `lifted`. Arranca en `boot.ts` y se re-exporta en `services.ts`.
- `pnpm --filter @central-dev/bot build` limpio (exit 0). Nada probado en Discord todavia.

## Archivos de la fase

- `apps/bot/src/modules/moderation/TempBanService.ts`
- `apps/bot/src/modules/moderation/ModerationService.ts`
- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/services.ts`
- `apps/bot/src/boot.ts`
- `memory.md`

## Intentos fallidos

- Ninguno pendiente. Nota: no se agrego tabla Prisma para bans temporales a proposito, porque el `buildCommand` de Render no corre `prisma migrate deploy` y la tabla no existiria en prod.

## Siguiente paso unico

- Probar en el guild de pruebas: `/mod mute-varios usuario:@A usuario2:@B` sin duracion y click en `1 dia`; despues `/mod ban usuario:@X duracion:2m razon:test` y confirmar que a los 2-3 minutos el usuario figura desbaneado y existe `MOD_TEMP_BAN_END` en `AuditLog`.
