# Handoff — Central Dev

## Objetivo

Confirmacion antes de cerrar ticket + reset del select del panel tras abrir.

## Estado actual

### Funciona
- Boton `Cerrar ticket` y `/ticket close` piden confirmacion (`Si, cerrar` / `Cancelar`).
- Tras abrir ticket por el select del panel, `panelService.refreshMessage` reedita el mensaje y limpia la opcion congelada.
- Sim `50/50 PASS`.

### Sin publicar
- Commit/push pendiente.

## Archivos en vuelo
- `apps/bot/src/events/index.ts`
- `apps/bot/src/modules/tickets/PanelService.ts`
- `apps/bot/src/commands/ticket.ts`
- `apps/bot/scripts/simulateFlow.ts`

## Siguiente paso
Commit + push; en Discord hard-refresh no aplica, el bot redeploy en Render basta. Probar abrir ticket (select vuelve a placeholder) y cerrar (pide confirmacion).
