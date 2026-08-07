# Handoff

## Objetivo
Restringir cierre de tickets a roles CloseRole/admin (no opener), mantener verificacion, y mostrar auditoria de quien cerro.

## Estado
Hecho en codigo local (sin commit/push aun):
- Bot: opener ya no puede cerrar; solo `canCloseTicket` (admin o roles de cierre del dashboard). Confirmacion Si/Cancelar intacta.
- Transcripcion HTML/TXT: meta con cerrado por + fecha. Publish Discord menciona closer.
- Embed de cierre: campo "Cerrado por". Mensaje ephemeral incluye quien cerro.
- Dashboard detalle de ticket: muestra cerrado por + fecha. Hint Config "Roles que cierran" actualizado.

## Archivos en vuelo
- `apps/bot/src/events/index.ts`
- `apps/bot/src/commands/ticket.ts`
- `apps/bot/src/modules/tickets/TicketService.ts`
- `apps/bot/src/modules/tickets/TranscriptService.ts`
- `packages/shared/src/transcript.ts`
- `apps/web/src/pages/ConfigPage.tsx`
- `apps/web/src/pages/TicketDetailPage.tsx`

## Intentos fallidos
Ninguno relevante.

## Siguiente paso
Commit+push a main y redeploy en Render para que aplique en prod. Verificar que el guild tenga `closeRoleIds` configurados (si esta vacio, solo admins cierran).
