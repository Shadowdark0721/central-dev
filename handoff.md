# Handoff

## Objetivo
Cerrar la fase de economia (bonus de dia perfecto) y endurecer el sistema de reputacion/blacklist: que un vouch inventado no pueda mover el puntaje. Antes: pagina publica `/r` del scamlog, premio semanal de actividad, despedida y anti-spam de avisos.

## Estado actual
### Funciona
- Bonus de dia perfecto (economia): `DailyQuestService.claimPerfectDay(guildId, userId)` es publico e idempotente (revisa el ledger del dia antes de pagar), paga 750 monedas con `QUEST_REWARD` y publica en el feed. `claim()` lo llama al cerrar la quinta mision y devuelve el bonus en el mensaje. Commiteado y pusheado en `437c53a`.
- Vouch verificado (reputacion): `Vouch` suma `verified`/`verifiedAt`; `createVouch` valida con `verifyVouchProof` (ticket del mismo guild, status CLOSED, y AMBOS usuarios entre `openerId`/`claimedById`). Solo los vouches verificados suman al score, al aviso de ticket y al ranking; los demas se guardan, se muestran con "sin prueba" y no mueven nada.
- `/reputacion vouch` acepta `ticket`; el dashboard tiene campo "Ticket de prueba" y muestra verificado/sin prueba en cada fila y en la ficha y en la pagina publica.
- Schema aplicado en prod (Supabase): `Vouch.verified` boolean default false y `Vouch.verifiedAt` timestamp, verificado por information_schema.
- Typecheck/build limpio en shared, db, bot, api y web. Sim completo 294 PASS / 0 FAIL, con 8 checks nuevos de verificacion de vouches.

### No funciona
- Nada conocido en codigo.

### Sin probar
- Nada de esta fase se probo en Discord ni en el dashboard real: el sim es lo unico que lo vio.
- Que el ranking quede vacio en prod mientras nadie tenga un ticket cerrado con otro usuario (es el comportamiento esperado, pero es un cambio visible).

## Archivos en vuelo
- Ningun cambio sin commitear al cerrar (se commitea y pushea al cerrar la fase).

## Cambios de sesion
- `apps/bot/src/modules/retention/DailyQuestService.ts` — `claimPerfectDay` nuevo e idempotente, `dayBounds()` extraido, `claim()` delega.
- `apps/bot/scripts/simulateFlow.ts` — seccion `retencion`: progreso real (gameRecord + economyTransaction DAILY/WORK) y reclamo de las 4 misiones restantes por el camino real, bonus en ledger, no doble pago, caso sin misiones. Seccion `reputacion`: vouches sin ticket, ticket inexistente, ticket sin cerrar, tercero colgado, ticket cerrado y ranking solo con verificados.
- `packages/db/prisma/schema.prisma` y `schema.postgres.prisma` — `Vouch.verified`/`verifiedAt`.
- `packages/db/prisma/migrations/20260918000000_vouch_verification/` y `migrations-postgres/20260918000000_vouch_verification/` — migraciones nuevas.
- `packages/shared/src/reputation.ts` — `ReputationScoreVouch` exige `verified`; `computeReputationScore` ignora los no verificados.
- `packages/shared/src/types.ts` — `VouchDTO.verified/verifiedAt`, `PublicReputationVouchDTO.verified`, `verifiedVouches`/`unverifiedVouches` en el perfil y en el publico.
- `apps/bot/src/modules/reputation/ReputationService.ts` — `verifyVouchProof`, `createVouch` con verificacion, DTOs, perfil, publico, aviso de ticket y ranking filtrado a verificados.
- `apps/bot/src/commands/reputation.ts` — opcion `ticket` en el subcomando `vouch`.
- `apps/web/src/pages/ReputacionPage.tsx` y `PublicReputationPage.tsx` — campo de ticket, badges verificado/sin prueba y conteo de vouches con prueba.
- `scripts/apply-vouch-verification-prod.mjs` — script idempotente que agrega las columnas en prod (ya corrido).
- `memory.md` — seccion de reputacion actualizada.

## Intentos fallidos
- Primer intento de check del bonus: el sim insertaba filas de `GuildDailyQuestCompletion` directo y esperaba el pago, pero nadie disparaba el camino de codigo. Enfoque: escritura directa en DB | Resultado: `null` | Por que fallo: el bonus vivia solo dentro de `claim()` y el sim no reclamaba. Ahora hay un metodo publico idempotente y el sim reclama de verdad.
- `pnpm sim` fallo con `P2022 The column main.Vouch.verified does not exist` porque la sim DB ya existia sin la columna. Se resolvio con `node scripts/sim-reset.mjs` (la sim la recrea con `db push`).

## Notas de verificacion
- `pnpm sim` necesita `DOTENV_CONFIG_PATH=C:\Central Dev\.env`.
- Antes de correr el sim tras cambiar schema: `node scripts/sim-reset.mjs`.
- No correr el sim completo y filtros en paralelo (locks de SQLite).
- El grafo de codebase-memory no indexaba este repo; se reindexo como `Central-Dev`. `apps/bot/scripts/` NO entra al grafo, asi que el sim solo se puede leer a disco.

## Siguiente paso
Verificar en el dashboard real (y en Discord) que un vouch con un ticket cerrado queda verificado y que uno sin ticket no mueve el puntaje.
