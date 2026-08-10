# Handoff

## Objetivo
Fix del falso "Prueba enviada" en Bienvenidas (panel OK, Discord vacio).

## Que se hizo
- API 400 si `!ok`; panel chequea `result.ok`; preview no exige canal en DB; mock `?preview` deja de fingir exito.

## Estado actual
- Commit+push pendiente en este turno (usuario pregunto si ya se pusheo).

## Archivos en vuelo
- `apps/bot/src/messages.ts`
- `apps/api/src/routes/messagePreview.ts`
- `apps/web/src/components/MessageTestPanel.tsx`
- `apps/web/src/lib/api-client.ts`
- `handoff.md`, `memory.md`

## Siguiente paso
- Tras push: esperar deploy Render y reintentar Enviar prueba (sin `?preview`, Guardar, buscar `[PRUEBA]`).
