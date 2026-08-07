# Handoff

## Objetivo
Aplicar el plan `docs/ECONOMIA.md` por fases. Esta sesion: commit local (sin push) de todo el trabajo pendiente previo, y Fases 1 y 2 completas (shared + ledger + daily/work + shop/inventario/items/roles + EconomyGameConfig) con build en verde y smoke test pasado. Sin push a GitHub ni deploy hasta que el usuario lo autorice.

## Estado actual
### Funciona
- Monorepo compila completo: `pnpm -r build` en verde (exit 0).
- Commit local `3016f93` ("sugerencias v2, actividad editable y auditoria: el dashboard ya no es una vitrina") con TODO el trabajo pendiente previo (sugerencias v2, actividad configurable, auditoria, seguridad, autoroles apply-all, migraciones economy_init). NO pusheado (pedido del usuario).
- Fases 1-2 de economia escritas (sin commit, esperando siguiente mensaje del usuario):
  - `packages/shared`: `ECONOMY_DEFAULTS`, `GAME_IDS`/`GameId`, `GAME_DEFAULT_EDGE`, `RARITIES`/`Rarity`, `ITEM_CATEGORIES`, `RARITY_COLORS`, `MIN_BET`/`MAX_BET`/`SESSION_TTL_MS` (constants); DTOs de economia (types); `economyConfigSchema`, `economyItemSchema`, `economyGameConfigSchema`, `economyAdjustBalanceSchema`, `economyBetSchema`, `economyJobSchema`, `economyTriviaQuestionSchema` (validators); semillas `defaultGamesConfig/defaultJobs/defaultBusinesses/defaultFishCatalog/defaultItems/defaultTriviaPack` (defaults).
  - `apps/bot/src/modules/economy/`: `EconomyService` (ledger transaccional: ensureUser/getConfig/getProfile/credit/debit/spend/grant/transfer/adjustBalance/resetUser/getTransactions/getLeaderboard/getGameConfig/setGameConfig/seedDefaults/seedGamesIfMissing), `DailyService` (racha + guard atomico), `WorkService` (jobs + cooldown), `ShopService` (buy/sell/use/inventory, roles por Discord, lucky box, boosters en memoria).
  - Comando `/economia` (balance, pay, daily, work, jobs, leaderboard, stats, shop, inventory, buy, sell, use, setup) en `apps/bot/src/commands/economia.ts`, registrado en commands/index.ts. Servicios en services.ts con inyeccion por constructor.
  - `packages/db/src/index.ts` exporta los tipos de economia.
- Smoke test temporal (borrado tras pasar): 38 PASS / 0 FAIL cubriendo ledger (credit/debit/insuficiente), transferencia con impuesto 2% + ledger TAX, daily (doble claim rechazado), work (cooldown), shop (compra/inventario/maxOwned/venta/uso/rol/caja), admin (adjust coins+gemas, reset), game config (seed + update). Se corrio contra una SQLite temporal `smoke-eco.db` con `DATABASE_URL` inline y `prisma db push`.
- DB local `dev.db` sincronizada con `prisma db push` (los modelos de economia ya estaban en schema desde la sesion previa; la migracion espejo `20260808000000_economy_init` existia sin commitear y quedo incluida en el commit local).

### Sin probar
- En Discord real: comandos `/economia` en Central Dev Tests (`1534393063961788476`) con BOT_PROFILE=test y START_BOT=true. Hace falta `deployCommands` (corre al boot) y sesion con el bot de pruebas.
- Fases 3+ (minijuegos, GifEngine, API routes, dashboard Economy) todavia NO escritas.

## Archivos en vuelo
- Nuevos: `apps/bot/src/modules/economy/{EconomyService,DailyService,WorkService,ShopService}.ts`, `apps/bot/src/commands/economia.ts`.
- Modificados: `packages/shared/src/{constants,types,validators,defaults}.ts`, `packages/db/src/index.ts`, `apps/bot/src/{services,commands/index}.ts`, `memory.md`, `handoff.md`.

## Cambios de sesion
- Commit local del backlog previo (3016f93), sin push.
- Fases 1-2 de ECONOMIA.md: shared + ledger + daily/work + shop + game config + comandos.
- Build en verde y smoke test 38/38 (archivo temporal eliminado).

## Intentos fallidos
- `updateMany` con `where: { guildId_userId }`: TS2353, el compound unique solo vale en where de unique/upsert; se cambio a scalares `guildId, userId`.
- Smoke test inicial: Alice no llegaba a pagar 2x350 en el shop; se agrego `adjustBalance` de fondo de prueba. Tambien el ledger esperaba 3 movimientos antes del transfer (eran 2) y `getInventory` no devuelve filas con quantity 0 (la asercion esperaba 0 en vez de ausencia).
- Code review: `getLeaderboard` ordenaba en JS tras `take` sin orderBy (top incorrecto) -> orderBy en DB (wallet/gems), netWorth con fetch completo; `resetUser` no registraba bank/gems ni limpiaba FishCatch/GameRecord; ledger de `use` con balanceAfter 0; `listJobs` con unlocked siempre true; ROLE/LUCKY_BOX con qty>1; transfer sin cap al receiver. Todo corregido.

## Siguiente paso
Probar `/economia` en Central Dev Tests (levantar API+bot de pruebas y web, deploy de comandos) y, cuando el usuario lo autorice, commit con humor + push a main y aplicar schema a Supabase (la migracion economy_init ya existe para ambos providers).
