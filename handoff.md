# Handoff

## Objetivo
Al anunciar, avisar tambien a rechazados (no solo aceptados).

## Estado
Codigo listo local (sin push de este fix):
- `announce` procesa REJECTED con `notified: false` y manda ticket+DM titulo "Postulacion rechazada".
- Canal publico de anuncios solo si hay aceptados.
- `terminar` sigue existiendo (mismo titulo rechazada).
- Respuesta slash muestra "Rechazos avisados".

Fase permisos ya en main: `a9a0db4`.

## Archivos en vuelo
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/bot/src/commands/application.ts`

## Intentos fallidos
Ninguno.

## Siguiente paso
Commit+push. Probar anunciar con aceptados y rechazados pendientes.
