# Handoff

## Objetivo
Bug de tickets: los roles elegidos en el dashboard para atender el ticket (el "Rol a llamar" por razon, `TicketReason.roleId`) eran etiquetados en el canal de ticket pero NUNCA recibian permisos del canal. El bot los mencionaba sin que pudieran ver/escribir el ticket.

## Que se hizo
- Diagnostico (via grafo `user-codebase-memory-mcp`, proyecto `C-Central-Dev`): `TicketService.open` arma `accessRoleIds` solo con admin+staff+close (`loadAccessRoleIds`), mientras que el ping usa `reason.roleId` + staffRoles. El "Rol a llamar" quedaba fuera de los overwrites. `staffRoleIds` del dashboard si guardan en `StaffRole` y recibian permisos; el unico rol roto era el de la razon.
- Fix: en `apps/bot/src/modules/tickets/channelPermissions.ts` nuevos helpers `ticketRoleOverwrite` (overwrite con permisos de ticket para un rol) y `ensureTicketRoleOverwrite` (lo agrega a la lista si el rol existe en el guild, no es @everyone y no esta ya).
- `TicketService.open`: aplica `ensureTicketRoleOverwrite(overwrites, guild, reason.roleId)` tras armar overwrites (cubre el camino de channelStyle materializado y el computado).
- `SetupService.applyPermissions` (POST `/api/guilds/:guildId/permissions/apply`): por cada ticket abierto busca el rol de su razon y lo aplica, para arreglar tickets ya existentes y el boton "Aplicar permisos" del dashboard.

## Estado actual
- `pnpm --filter @central-dev/bot build` OK (tsc sin errores).
- `pnpm sim -- --filter=tickets` con `DOTENV_CONFIG_PATH=C:\Central Dev\.env`: 81 PASS / 0 FAIL.
- Commit de la fase anterior (handoff/memory de Live Share) pusheado: `1df2154`.
- Working tree: 3 archivos de codigo + handoff/memory con el fix, sin commitear (fase actual).

## No probado
- En vivo en Discord: no se abrio un ticket real. El sim mockea overwrites como no-op, asi que la asignacion real de permisos no se verifico contra Discord.

## Archivos en vuelo
- `apps/bot/src/modules/tickets/channelPermissions.ts`
- `apps/bot/src/modules/tickets/TicketService.ts`
- `apps/bot/src/modules/setup/SetupService.ts`
- `handoff.md`, `memory.md`

## Siguiente paso
- Commit + push de esta fase al llegar el siguiente mensaje del usuario (git-phase-commits).
- Probar en Discord real: setear "Rol a llamar" en una razon, abrir ticket y confirmar que el rol ve el canal; para tickets ya abiertos, usar "Aplicar permisos" del dashboard.
