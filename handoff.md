# Handoff

## Objetivo
Fase 2: economia, actividad y retencion no funcionaban en produccion y la experiencia no generaba comunidad. Fase 1 (red de reputacion) cerrada. Fase 3 (simulador determinista) cerrada en este bloque.

## Estado actual
### Funciona
- Fase 1 (reputacion): modelo, migraciones, servicio, comandos, API, dashboard y pagina publica. Schema YA aplicado en prod (4 tablas, 0 filas al momento de aplicar).
- Fase 2: `ECONOMY_ENABLED`, `RETENTION_ENABLED` y `REPUTATION_ENABLED` en true en `render.yaml` (antes apagados, por eso los ~25 comandos no existian en Discord). `activityEnabled`/`xpEnabled` encendidos en el guild de prod.
- `CommunityFeedService`: avisos publicos de subida de nivel, logro, dia perfecto, hito de racha y jugada grande; token bucket 8/min por guild y dedupe 120s.
- Bug real arreglado: las subidas de nivel nunca se anunciaban si el guild no tenia roles de nivel configurados.
- `/perfil [usuario]`: tarjeta unificada (nivel, XP, ranking, cartera, racha, misiones, logros). Publica al consultar a otro, ephemeral al consultarte a ti.
- Fase 3: `pnpm sim` completo queda 268 PASS / 0 FAIL, estable en 3 corridas seguidas y sin FAILs intermitentes. `--filter=bienvenidas` 13/13.
- Typecheck limpio en shared, db, bot, api y web. Los 8 errores de tipos que quedan en `scripts/simulateFlow.ts` son PREEXISTENTES (lineas 1353, 2222-2224, 2332) y no bloquean nada: el script no entra en el `tsconfig` del bot.

### No funciona
- Nada conocido en codigo.

### Sin probar
- Nada de esto corrio en Discord real: ni `/perfil`, ni los avisos del feed, ni la economia ya encendida. Falta ver el deploy.

## Archivos en vuelo
- `apps/bot/scripts/simulateFlow.ts` con los cambios del simulador determinista, commiteado y pusheado en la fase 3.
- Ningun cambio sin commitear de esta sesion.

## Cambios de sesion (fase 3)
- `apps/bot/scripts/simulateFlow.ts`:
  - `mockClient.on/once` guardan handlers en un `Map` y `mockClient.emit` ahora es `async` y los espera con try/catch (`SIM HANDLER ERROR`). `emitInteraction` hace `await mockClient.emit(...)` + `wait(50)` en lugar de disparar y esperar 250ms fijos: se fueron los FAILs intermitentes.
  - Helpers nuevos `waitForTicketNumber(number)` y `waitForTicketClosed(ticketId)` para no leer la DB antes de que el handler commitee.
  - `secNumeracion` reescrita: cierra el ticket 1 primero y abre los numeros 2/3/4 con `openerTwoMember`/`openerThreeMember`/`openerMember` (el limite es por usuario, antes se bloqueaba y encadenaba un crash en `transcripcion`).
  - `secReset` espera el ticket del ciclo nuevo (`cycle > 1` y estado activo) y lo cierra al terminar, para no dejar tickets abiertos que bloqueen las secciones siguientes.
  - `secPostulaciones` abre el fallback con `openerTwoMember` y cierra tambien `fallbackTicket`.
  - `openReviewTicket` ya no parsea el reply: espera el ticket OPEN mas nuevo del panel.
- `memory.md`: nota estable del despacho de eventos del sim y del limite de tickets por usuario.

## Intentos fallidos
- Primer intento de `secNumeracion`: agregue los tickets 2 y 3 con otros openers pero sin cerrar el ticket 1; el contador se reinicia cuando no quedan activos, el primer open salio numero 1 y mis esperas quedaron desfasadas.
- Segundo intento: espere `ticketCounter === 1`, pero `TicketService.open` actualiza el contador ANTES de crear el ticket, asi que la busqueda encontraba el ticket viejo del ciclo 1 y `cycle` daba 1.
- `emitInteraction` con `wait(250)` fijo: cada corrida fallaba en un lugar distinto (reply vacio, ticket aun OPEN). No sirve esperar por tiempo; hay que esperar al handler.

## Notas de verificacion
- `pnpm sim` necesita `DOTENV_CONFIG_PATH=C:\Central Dev\.env`.
- No correr el sim completo y filtros en paralelo contra el mismo archivo (locks de SQLite).
- Queda un dev server de Vite en `localhost:5173` de una fase anterior; matarlo si molesta.

## Siguiente paso
1. Confirmar en Discord tras el deploy: `/perfil`, una subida de nivel con el canal de anuncios puesto, un logro y una mision diaria completa.
2. Verificar que aparezcan `/economia`, `/coinflip`, `/sorteo`, `/misiones` y `/logros` en el picker de comandos.
3. Pendiente de producto (no hecho): enganchar la jugada grande del `MinigameEngine` al feed, reestructurar los 13 subcomandos de `/economia` en comandos top-level memorables, premio semanal automatico del ranking y limpieza de comandos que no aportan retencion.
