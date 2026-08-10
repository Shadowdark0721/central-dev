# Handoff

## Objetivo
En las configuraciones de postulaciones, toggle abierto/cerrado (ya existia en el dashboard) + aviso bonito cuando un usuario intenta abrir el ticket de postulacion con las postulaciones cerradas: mensaje ephemeral con la imagen del gato (la misma de "postulacion recibida").

## Que se hizo
- Confirmado: el toggle "Postulaciones abiertas/cerradas" ya existia en `PostulacionesPage.tsx` ConfigTab y el backend ya persistia `applicationsOpen` (`GuildConfigDTO`, `configUpdateSchema`, `loadConfig`).
- El bot ya tenia el gate en `TicketService.open` (linea ~76): si la razon es postulacion y `!guildRow.applicationsOpen`, bloqueaba y respondia un texto plano.
- Mejorado ese aviso en `apps/bot/src/modules/tickets/TicketService.ts`:
  - `ReplyFn` ahora acepta `string | ReplyPayload` (`{ content?, embeds? }`).
  - Nuevo metodo privado `replyApplicationsClosed`: embed con titulo "Postulaciones cerradas", descripcion clara y `setImage` con `resolveApplicationImageUrls({ applicationReceivedImageUrl }).received` (el gato de "recibida"); content de texto para no romper el sim.
  - Se descarto inyectar `gifEngine` (GIPHY_API_KEY no esta en .env); se reusa la imagen de config que ya tiene el gato.
- `apps/bot/src/events/index.ts`: el callback del gate de `ticketService.open` ahora renderiza `content` + `embeds` (antes solo `content`).

## Estado actual
- `tsc` de `@central-dev/bot` OK.
- Sim `--filter=postulaciones`: 33 PASS, 0 FAIL (incluido "postulacion cerrada: aviso ephemeral" y "no abre ticket").
- Working tree con la fase SIN commit ni push. Render corre hasta `6db876d`.

## No probado
- Ver en vivo (Central Dev Tests) que el ephemeral muestra el trailer/gato al intentar postularse con postulaciones cerradas.

## Archivos en vuelo
- `apps/bot/src/modules/tickets/TicketService.ts`
- `apps/bot/src/events/index.ts`
- `handoff.md`

## Siguiente paso
- Al llegar el proximo mensaje: commit + push a main (mensaje corto y con humor, sin emojis).
- Opcional: probar en vivo el aviso en Central Dev Tests (BOT_PROFILE=test) con `applicationsOpen=false`.