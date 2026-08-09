# Handoff

## Objetivo
Fase 2 del bug de tickets. Tras el fix del "Rol a llamar", el boton "Aplicar permisos" del dashboard (`POST /api/guilds/:guildId/permissions/apply`) fallaba con `DataError: Supplied parameter is not a cached User or Role` y el toast mostraba "No se pudieron aplicar permisos".

## Que se hizo
- Diagnostico (via grafo `user-codebase-memory-mcp`, proyecto `C-Central-Dev`): `applyGuildPermissions` (apps/bot/src/setup.ts) solo hace `guilds.fetch(guildId)`; `SetupService.applyPermissions` fetchea canales y roles pero NUNCA miembros. El loop de tickets abiertos arma overwrites con `ticket.openerId` (member id, sin `type`); si el opener no esta en `guild.members.cache`, `permissionOverwrites.set()` de discord.js no puede resolver el id a User ni Role y tira `DataError`. Bug latente que destapo el boton de aplicar permisos.
- Fix en `apps/bot/src/modules/setup/SetupService.ts` (fase 2):
  - Antes del loop de tickets abiertos, `guild.members.fetch({ user: openerIds })` (ids unicos de openers, con catch) para poblar la cache de miembros.
  - `setChannelOverwrites` por ticket envuelto en try/catch con `logger.warn` (un ticket con miembro que ya no esta en el server no aborta el resto; `ticketsFixed` solo cuenta exitos).
- Fase 1 (el fix de "Rol a llamar" con permisos) commit+push en `f5c1d49` antes de aplicar la fase 2, segun git-phase-commits.

## Estado actual
- `pnpm --filter @central-dev/bot build` OK.
- `pnpm sim -- --filter=tickets` OK (81 PASS / 0 FAIL).
- Fase 2 (SetupService.ts + handoff/memory) SIN commitear en el working tree.

## No probado
- En vivo en Discord: no se probo el boton "Aplicar permisos" contra un server real con el fix del fetch de miembros. El sim no cubre `applyPermissions`.

## Archivos en vuelo
- `apps/bot/src/modules/setup/SetupService.ts`
- `handoff.md`, `memory.md`

## Siguiente paso
- Commit + push de la fase 2 al llegar el siguiente mensaje del usuario.
- Probar en Discord real: abrir un ticket con "Rol a llamar" seteado, y despues tocar "Aplicar permisos" en el dashboard (deberia responder ok y listar tickets: N).
