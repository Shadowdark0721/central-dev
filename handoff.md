# Handoff

## Objetivo
Staff (Soporte) con acceso y notificacion al abrir ticket, sin depender de "Aplicar permisos".

## Que se hizo
- Fix permisos al abrir: `ensureAccessRoleOverwrites` (commit `059e546`, pusheado).
- Fix pings: mensaje 1 solo con `@usuario` + `@roles staff` (content, notifica); mensaje 2 embed de bienvenida sin menciones (Discord no notifica dentro de embeds). Campo "Abierto por" ahora muestra nombre, no `<@id>` falso en embed.

## Archivos en vuelo
- `apps/bot/src/modules/tickets/TicketService.ts` (ping split, sin commit)

## Estado actual
- Permisos: en prod tras `059e546`. Pings: cambio local pendiente commit/push.

## No probado
- Notificacion real de @Soporte en Discord post-fix de pings.

## Siguiente paso
- Commit+push del split de ping; deploy; abrir ticket y confirmar que Soporte recibe notificacion roja.
