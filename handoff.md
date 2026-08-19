# Handoff

## Objetivo
Contador de pings fantasma por usuario en prod.

## Estado actual
### Funciona
- Loop REST de molestar (`069eb85`). Sin confirmacion de velocidad.

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.

### Sin probar
- `hitCount` en listar/desactivar. ALTER + push en curso.

## Archivos en vuelo
- Ninguno tras el push.

## Cambios de sesion
- Columna `GhostPing.hitCount`. Flush cada 10. Listar y desactivar muestran el total de la ronda.

## Intentos fallidos
- Ninguno en el contador.

## Siguiente paso
Tras el deploy de Render, `/mod molestar listar` y desactivar para ver el numero. Reactivar arranca en 0.
