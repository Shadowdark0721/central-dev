# Handoff

## Objetivo
Soft mute / monitor: borrar automaticamente todos los mensajes de un usuario elegido, con activar/desactivar/listar.

## Estado actual
### Funciona
- Push `4fb3118` en `main`.
- Render deploy `dep-da2edeoae00c73bt2u3g` live (commit 4fb3118).
- Logs: "Conectado como Central Dev Resurfaced#5520", "Comandos Discord sincronizados (37) en 2 servidor(es)", "Bot listo", "Monitores de mensajes cargados" (count 0). El 37 no sube porque `monitor` es grupo de `/mod`.

### No funciona
- Sweep de encuestas en prod: falta enum `PollStatus`.

### Sin probar
- `/mod monitor activar|desactivar|listar` en Discord. Que el delete automatico pegue en todos los canales.

## Archivos en vuelo
- Ninguno de esta fase (ya en main).

## Cambios de sesion
- Commit+push del monitor. Deploy live y slash sincronizado al boot.

## Intentos fallidos
- Ninguno en Discord todavia.

## Siguiente paso
Probar `/mod monitor activar` contra un usuario de prueba; si no aparece el grupo, recargar el cliente de Discord.
