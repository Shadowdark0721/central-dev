# Handoff

## Objetivo
Loop de ping fantasma mas corto (~1.2s) sin comerse el bucket de canal (5 msg / 5s).

## Estado actual
### Funciona
- Molestar + caption opcional en prod (`ccbfbbe`).

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.

### Sin probar
- REST directo + cola por canal + 1200ms. **Listo para push.**

## Archivos en vuelo
- `apps/bot/src/modules/moderation/GhostPingService.ts`

## Cambios de sesion
- POST/DELETE por REST, sin fetch de canal.
- 1200ms entre envios del mismo canal (por debajo de 5/5s).
- Varios targets en el mismo canal se serializan.
- Si el send falla, espera 1200ms enteros (no reintenta en 0ms).

## Intentos fallidos
- El ciclo de ~5s era fetch + send + 1250ms extra.

## Siguiente paso
Commit+push a main. Medir el ciclo en Discord tras el deploy de Render.
