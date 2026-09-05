# Handoff

## Objetivo
Fix de `/ticket remove` y `Quitar del ticket`: no sacaba al usuario del canal.

## Estado actual
### Funciona
- Build limpio (5 paquetes, 0 errores TS).
- Fix aplicado: `removeParticipant` niega con overwrite explicito en vez de borrarlo.

### No funciona
- Nada conocido.

### Sin probar
- Quitar a un miembro con rol de staff del ticket y confirmar que pierde ver y escribir.

## Archivos en vuelo
- Sin cambios sin commitear tras el push.

## Cambios de sesion
- `apps/bot/src/modules/tickets/channelPermissions.ts` — nuevo `ticketMemberDeny` con deny de ViewChannel, SendMessages, ReadMessageHistory, AttachFiles y EmbedLinks.
- `apps/bot/src/modules/tickets/TicketService.ts` — `removeParticipant` usa `permissionOverwrites.edit(targetId, ticketMemberDeny())` en vez de `delete(targetId)`; causa: `delete` revierte a heredado y quien tiene rol con allow segui viendo y escribiendo.

## Intentos fallidos
- Ninguno. La causa era clara tras leer el codigo via codebase-memory: `delete` no niega, solo quita el overwrite individual.

## Siguiente paso
Verificar en Discord real que el usuario quitado deja de ver el canal.
