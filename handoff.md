# Handoff

## Objetivo
Los roles de staff (ej. Soporte) deben tener acceso al canal apenas se abre un ticket, sin depender de "Aplicar permisos".

## Que se hizo
- Bug: si el guild tenia `channelStyle.ticketOverwrites` guardado, `TicketService.open` usaba ese snapshot congelado y no inyectaba los roles admin/staff/close actuales de la DB.
- Fix: `ensureAccessRoleOverwrites` en `channelPermissions.ts` (upsert de permisos de ticket por rol) y llamada en `open` despues de materializar el estilo.
- `ensureTicketRoleOverwrite` ahora hace upsert (mismo helper) para el rol a llamar de la razon.

## Archivos tocados
- `apps/bot/src/modules/tickets/channelPermissions.ts`
- `apps/bot/src/modules/tickets/TicketService.ts`

## Estado actual
- Cambio local sin commit. Pendiente deploy + prueba abriendo ticket nuevo con rol Soporte configurado.

## No probado
- Ticket real en Discord post-fix.

## Siguiente paso
- Deploy; abrir ticket de prueba y confirmar que Soporte ve/escribe sin pulsar "Aplicar permisos".
