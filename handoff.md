# Handoff

## Objetivo
Matar pings fantasma zombies y que desactivar corte el loop de verdad.

## Estado actual
### Funciona
- Embed de listar (`dbc6b9e`).

### Hecho ahora
- DELETE de todas las filas `GhostPing` en prod.
- Restart del servicio Render.

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.
- Desactivar decia "no activo" si no habia fila y NO mataba el timer en memoria. Por eso seguia mandando.

### Sin probar
- Fix: stop en memoria primero + chequeo de DB cada 4s.

## Archivos en vuelo
- `apps/bot/src/modules/moderation/GhostPingService.ts`

## Cambios de sesion
- `disable` siempre mata job+timer aunque la fila ya no exista.
- Si la fila desaparece, el tick se suelta solo.

## Intentos fallidos
- Desactivar con fila ya borrada dejaba el loop vivo (deploy viejo o memoria huerfana).

## Siguiente paso
Confirmar que el chat dejo de recibir pings. Push del fix.
