# Handoff

## Objetivo
Postulacion: aprobar/rechazar sin ID (detectar canal) + context menus Apps.

## Estado
- Codigo listo: `decideByChannel`, slash sin option id, Apps Message: Aprobar/Rechazar/Anunciar.
- Al abrir ticket de postulacion se crea `Application` PENDING.
- Pendiente commit+push y Render (deployCommands al boot registra menus).

## Archivos en vuelo
- `apps/bot/src/commands/application.ts`, `commands/index.ts`
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/bot/src/modules/tickets/TicketService.ts`
- `memory.md`, `handoff.md`

## Intentos fallidos
- TS2345 en events: execute tipado solo Message; ampliado a union User|Message.

## Siguiente paso
Push main; tras live probar Apps > Aprobar/Rechazar en canal de postulacion.
