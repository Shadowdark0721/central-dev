# Handoff

## Objetivo
Postulacion staff: formulario en texto (sin modal) + mencionar opener; razon encima de Otro.

## Estado
- Codigo: `ApplicationService.start` manda `STAFF_MODERATOR_APPLICATION_FORM` + mention; controles de ticket siempre.
- Defaults: Postulacion a staff antes de Otro; `isApplication` en seed de setup.
- Supabase: sortOrder Postulacion=4, Otro=5 (al final).
- Pendiente push/deploy + sync del panel en Discord para ver el orden.

## Archivos en vuelo
- `packages/shared/src/defaults.ts`
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/bot/src/modules/tickets/TicketService.ts`
- `apps/bot/src/modules/setup/SetupService.ts`

## Intentos fallidos
Ninguno en este cambio.

## Siguiente paso
Commit+push main, esperar Render live, sync panel (dashboard o setup).
