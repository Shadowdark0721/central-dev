# Handoff

## Objetivo

Agregar borrado masivo de mensajes con filtros en Central Dev: `/mod purge` y su alias `/mod clear`, para eliminar X mensajes de un usuario, de bots, de humanos, de un canal concreto o que contengan cierto texto.

## Estado actual

- `/mod purge` y `/mod clear` existen como subcomandos de `/mod` en `apps/bot/src/commands/moderation.ts`, armados por `configurePurgeSubcommand`.
- Opciones (todas opcionales): `cantidad` (1-500, default 50), `usuario`, `canal` (solo texto/anuncios, default el actual), `bots` (solo bots), `humanos` (solo personas), `contiene` (texto, case-insensitive).
- Gate: `canAccessDashboardWrites` (owner o dashboard FULL). Se revalida en runtime porque Discord no oculta subcomandos.
- Logica nueva en `ModerationService.purgeFiltered`: recorre el historial con `messages.fetch` (corte de 14 dias, tope de escaneo 10x la cantidad), borra en lotes de 100 con `bulkDelete` y usa `.delete()` cuando queda un solo mensaje (bulkDelete exige 2+), y escribe `AuditLog` accion `MOD_PURGE_FILTERED` con `count`, `requested`, `userId`, `botsOnly`, `humansOnly` y `contains`.
- `pnpm --filter @central-dev/bot build` compila limpio (exit 0).
- NO se probo en Discord: falta reiniciar el bot para que `deployCommands` registre los subcomandos nuevos.

## Archivos de la fase

- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/modules/moderation/ModerationService.ts`
- `memory.md`

## Intentos fallidos

- Ninguno en esta fase. Nota: `memory.md` afirmaba que `/purge` y `/limpiar` eran comandos top-level, pero el indice de `commands/index.ts` no los registra; el dato se corrigio en `memory.md`.

## Siguiente paso unico

- Reiniciar el bot (perfil test o prod) y probar en Discord: `/mod purge cantidad:10 bots:true` en un canal de pruebas, `/mod purge usuario:@X cantidad:5 canal:#canal`, y confirmar que un usuario sin dashboard FULL recibe el mensaje de bloqueo.
