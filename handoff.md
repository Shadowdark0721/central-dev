# Handoff

## Objetivo
Aplicar `docs/ECONOMIA.md` por fases, todo local sin deploy a produccion. Esta sesion: commit local de Fases 1-2 (hecho), y Fases 3-4 completas (MinigameEngine + GifEngine + quicks + higher-lower + crash + mines) sin commitear. Sin push ni deploy hasta autorizacion del usuario.

## Estado actual
### Funciona
- `pnpm -r build` en verde (exit 0).
- Commit local `181169c` ("economia fases 1-2: ledger a prueba de balas, daily, trabajo y shop con rol VIP") con Fases 1-2. NO pusheado (pedido del usuario).
- Fases 3-4 escritas (sin commit, esperando siguiente mensaje):
  - `apps/bot/src/modules/economy/GifEngine.ts`: Giphy con cache 10 min y fallback a null; key `GIPHY_API_KEY` (agregada a `.env.example` como placeholder; sin key funciona igual).
  - `apps/bot/src/modules/economy/MinigameEngine.ts`: GameContext (edit, setState, tick, finish, isResolved), Minigame interface, `encodeMinigameAction` con nonce, create (validaciones + wager + sesion + start con refund si falla), handleCustomId (parseo `minigame:<sid>:<action>:<data?>:<nonce>`, valida existencia/estado/dueno/expiración), resolveSession con guard `updateMany WHERE status=ACTIVE` (sin doble payout), timeoutSession con REFUND + TIMEOUT, cleanup cada `SESSION_CLEANUP_INTERVAL_MS`, `resolvedSessions` Set para cortar ticks en vuelo.
  - Juegos en `apps/bot/src/modules/economy/games/`: CoinflipGame (2x sin edge), DiceGame (exacto 6x / over 2x), HigherLowerGame (mult (2(1-edge))^g, redraw en empate, max 10 aciertos), CrashGame (crashPoint=(1-edge)/r clamp [1.01,10000], tick 1.15^n cada CRASH_TICK_MS, cashout bet*mult*(1-edge), explosion con GIF), MinesGame (24 celdas + cobrar en 5 filas x 5 botones = limite de Discord, mult=(1-edge)*prod((25-(i-1))/(25-b-(i-1))), bomba pierde).
  - Comandos `/coinflip /dice /higher-lower /crash /mines` en `apps/bot/src/commands/games.ts`; `CommandHandler.builder` ampliado con `SlashCommandOptionsOnlyBuilder`.
  - Wiring: services.ts registra gifEngine + gameManager (5 juegos), events/index.ts rutea `minigame:` antes de sugerencia-vote, boot.ts arranca `gameManager.start()`.
- Smoke test de la engine (temporal, borrado): 26 PASS / 0 FAIL (quicks, higher-lower cashout y acierto, crash tick + cashout + payout exacto, mines revelar/cashout/bomba, guards de duplicado/otro usuario/monto minimo). Mini test posterior de las correcciones de review: 5 PASS / 0 FAIL (reorden wager-sesion y sin doble payout tras tick).
- Los `.db` temporales de smoke viven en `packages/db/prisma/` (relativos al schema), no en `packages/db/`.

### Sin probar
- En Discord real: `/coinflip /dice /higher-lower /crash /mines` y los botones en Central Dev Tests con BOT_PROFILE=test. La animacion de crash en vivo y los GIFs (sin GIPHY_API_KEY local no hay GIFs, solo embeds estaticos).
- Fases 5+ (blackjack, roulette, fishing, trivia, dungeon, negocios, leaderboards, API routes, dashboard Economy).

## Archivos en vuelo
- Nuevos: `apps/bot/src/modules/economy/{GifEngine,MinigameEngine}.ts`, `apps/bot/src/modules/economy/games/{CoinflipGame,DiceGame,HigherLowerGame,CrashGame,MinesGame}.ts`, `apps/bot/src/commands/games.ts`.
- Modificados: `apps/bot/src/{services,commands/index,events/index,boot}.ts`, `.env.example`, `memory.md`, `handoff.md`.

## Cambios de sesion
- Commit local 181169c (Fases 1-2).
- Fases 3-4: engine de minijuegos + GIFs + 5 juegos + comandos.
- Fixes de code review: reorden create (sesion antes que wager, si falla borra la sesion), `resolvedSessions` en el engine para cortar el tick de crash tras un cashout, `isResolved()` en el contexto, guard de nulidad de sesion.

## Intentos fallidos
- Build inicial: comas sueltas en la cadena del SlashCommandBuilder de games.ts (TS1003); `SlashCommandOptionsOnlyBuilder` no entraba en CommandHandler; cast de Json sin pasar por `unknown` (TS2352/TS2339); `Record<string, string|number>` no aceptaba `undefined`. Corregido.
- Smoke: crash con crashPoint aleatorio bajo explota en tick 1, la asercion esperaba mult>1 a los 1.2s (flaky) -> asercion acepta FINISHED o mult>1.
- Smoke DB: los archivos viven en `packages/db/prisma/`, borraba la ruta equivocada y el reset no limpiaba tablas sembradas (FK fail en EconomyConfig) -> borrar `packages/db/prisma/smoke-*.db` antes de push.
- Review: doble edit del tick de crash tras cashout (per-context resolved no compartido) -> Set global `resolvedSessions`; wager antes de crear sesion podia perder la apuesta si fallaba el create -> sesion primero, delete si falla el wager.

## Siguiente paso
Probar los 5 minijuegos en Central Dev Tests (levantar API+bot de pruebas + web, deploy de comandos) y, cuando el usuario lo autorice, commit con humor + push a main.
