# Handoff

## Objetivo
Que aprobar/rechazar postulacion NO avise al usuario; solo `recibida` avisa al toque. Aceptados avisados al anunciar; rechazados al terminar.

## Estado
Codigo listo local (sin commit/push):
- `decide`: solo status ACCEPTED/REJECTED, sin `sendTicketAndDm` ni `notified: true` al rechazar.
- `announce`: asigna rol + avisa ticket/DM (accept + welcome) + canal de anuncios.
- `terminate`: sigue avisando rechazados no notificados.
- `acknowledgeByChannel` (recibida): sin cambios, sigue avisando.
- Hints dashboard Postulaciones actualizados.

## Archivos en vuelo
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/web/src/pages/PostulacionesPage.tsx`
- `memory.md`
- `handoff.md`

## Intentos fallidos
Grafo MCP desfasado en ApplicationService; index_repository fallo. Se extrajo el bloque con node.

## Siguiente paso
Commit+push a main y esperar Render. Probar: aprobar sin DM, anunciar con DM, rechazar sin DM, terminar con DM.
