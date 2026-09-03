# Handoff

## Objetivo
Anadir postulacion para Middleman Department al sistema de tickets: nueva razon (sexta opcion del panel), formulario propio, seccion nueva en el mensaje de tickets, panel de Discord actualizado y deploy en produccion.

## Estado actual
### Hecho
- `packages/shared/src/defaults.ts`: nuevo `MIDDLEMAN_APPLICATION_FORM` (texto verbatim del usuario, con emojis y acentos), array `.join("\n")` igual que el formulario de staff.
- `apps/bot/src/modules/applications/ApplicationService.ts`: `start` elige el formulario por label de la razon (`/middleman/i` -> middleman, resto -> staff). Import agregado.
- `apps/bot/src/modules/tickets/PanelService.ts`: fallback de descripcion del panel ahora incluye seccion "POSTULACIONES ABIERTAS" con staff, academia y middleman (durable: sobrevive a "Actualizar panel" porque `Guild.welcomeMessage` es null en prod).
- Prod Supabase (via `scripts/apply-middleman-prod.mjs`): upsert de `TicketReason` `middlemanappmain01` ("Postulacion a middleman", emoji 🤝, sortOrder 7, `isApplication` true, enabled) y PATCH 200 del mensaje del panel en Discord (embed con la seccion nueva + select `ticket-panel` con 7 opciones; middleman queda sexta, "Otro" septima).
- Deploy Render: commit `82249de` LIVE (auto-deploy funciono, no hizo falta trigger manual).
- Fase anterior (boosts dedupe por message.id) commiteada y pusheada al inicio de la sesion (`6dcb377`).
- Build de shared y bot OK antes de cada push.

### No hecho / decisiones
- Dashboard no requeria cambios de codigo: ReasonsTab y PostulacionesPage leen razones/aplicaciones de la DB, ya aparecen solas; el deploy actualizo el dashboard servido.
- `Guild.welcomeMessage` en prod se dejo en null a proposito: ese campo tambien alimenta el embed de apertura de cada ticket y poner ahi el texto del panel lo corromperia.
- El formulario del usuario termina en "⚠️ IMPORTANTE" sin texto posterior (asi lo envio el usuario, se respeto verbatim).
- El emoji del reason es 🤝 (🛡️ ya lo usa "Postulacion a staff").

## Intentos fallidos
- Primer INSERT en Supabase fallo con 23502 (null en `updatedAt`): la columna no tiene default en Postgres, Prisma la setea a nivel cliente. Solucion: incluir `"updatedAt" = now()` en el INSERT.

## Archivos en vuelo
- Sin cambios sin commitear relevantes. Scripts de sesion sin trackear en `scripts/` (patron ya existente): `apply-middleman-prod.mjs` (idempotente, re-ejecutable), `check-prod-state-middleman.mjs`.
- Sin trackear de sesiones previas: `.freebuff/`, `prisma-engines-6.19.3.tgz`, otros `scripts/*.mjs`, imagenes png/jpg.

## Siguiente paso
- Probar en el servidor real: abrir ticket "Postulacion a middleman" y verificar que llega el formulario de middleman (no el de staff), y que el panel muestra la seccion POSTULACIONES ABIERTAS con las 7 opciones.
- Si el usuario quiere completar el bloque "⚠️ IMPORTANTE" del formulario, editar `MIDDLEMAN_APPLICATION_FORM` en shared, pushear y republicar panel si hace falta.
