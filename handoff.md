# Handoff

## Objetivo
Limitar a 1 ticket abierto por usuario y blacklist de creacion de tickets en el dashboard.

## Estado actual
### Hecho
- `TICKET_OPEN_LIMIT_PER_USER` = 1 (antes 3).
- Modelo `TicketBlacklist` en sqlite + postgres; tabla aplicada en prod Supabase.
- Guard en `TicketService.open` (blacklist + limite).
- API `GET/POST /ticket-blacklist` y `DELETE /ticket-blacklist/:userId`.
- Dashboard: pagina `ticket-blacklist` bajo nav Tickets > Blacklist.
- Preview mocks en `api-client`.

### No funciona
- Nada confirmado por el usuario.

### Sin probar
- Abrir 2do ticket en Discord tras deploy.
- Anadir/quitar usuario desde el panel en prod.

## Archivos en vuelo
- `packages/shared/src/constants.ts`
- `packages/shared/src/types.ts`
- `packages/db/prisma/schema.prisma`
- `packages/db/prisma/schema.postgres.prisma`
- `apps/bot/src/modules/tickets/TicketService.ts`
- `apps/api/src/routes/tickets.ts`
- `apps/web/src/pages/TicketBlacklistPage.tsx`
- `apps/web/src/App.tsx`
- `apps/web/src/components/DashboardLayout.tsx`
- `apps/web/src/lib/api-client.ts`

## Cambios de sesion
- Limite 1 ticket abierto (OPEN/CLAIMED) por opener.
- Blacklist por guild+userId con motivo opcional.

## Intentos fallidos
- Ninguno relevante.

## Siguiente paso
Confirmar en Discord: segundo ticket rechazado; blacklist bloquea; quitar de blacklist permite otra vez.
