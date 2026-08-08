# Handoff

## Objetivo
Se confirmo que el GET /api/bot/config 500 en prod era por DB atrasada (no codigo). Sync del schema HEAD a la DB Supabase prod (Management API, idempotente) + gate de comandos de economia con ECONOMY_ENABLED=false en Render. Todo menos economia sube a produccion; economia aun no.

## Estado actual
### Aplicado
- DB prod (`lljiyafofhjqlwkssbdt`): aplicado DDL completo idempotente desde `schema.postgres.prisma` HEAD (enums, CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS, indices y FKs con guardas). Verificado: 41 tablas + 7 enums; `Guild` con todas las columnas nuevas; `SELECT` de config OK (antes `42703 column suggestionChannelId does not exist`).
- Bot: `apps/bot/src/env.ts` agrega `economyEnabled` (default true); `apps/bot/src/commands/index.ts` excluye economia/admin/games cuando `false`; `render.yaml` setea `ECONOMY_ENABLED=false` en prod.
- Build: `pnpm -r build` OK (db, shared, bot, web, api). tsc OK.
- El DDL de sync envio 476 statements via Management API (un fallo de gateway reintentado OK).

### Archivos en vuelo / pendiente de RENDER
- Cambios de la fase anterior sin commitear: reseñas review (ReviewService, TicketService, events, ticket.ts, simulateFlow, schema), migration `20260808120000_review_request` (antecedentes: columnas `reviewRequestedAt`/`reviewRequestedBy` en Ticket).
- Commit con humor + push a main para disparar el deploy de Render (aun NO hecho; edto es el siguiente paso obligado antes de esta tarea).
- `ECONOMY_ENABLED=false` esta en render.yaml; para habilitar economia en el futuro: setear a true en Render (o quitar) y redeploy para registrar comandos.

## Intentos fallidos
- `runApply.mjs` (batches multi-statement) fallo por: split por lineas rompia bloques, y rate-limit 429 con concurrencia. Resuelto con `runApply3` serial + retry (idempotente) generado con `buildApplySql.mjs` correcto.

## Siguiente paso
- Commit + push a main (primero commit fase reseñas con humor, luego la anterior? git-phase-commits): enviar ambos grupos y push. Verificar deploy en Render y el /api/health.

## Notas
- DB prod no tiene `_prisma_migrations`; schema se aplica con Management API (`POST /v1/projects/{ref}/database/query`), como dicta memory.md.