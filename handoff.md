# Handoff

## Objetivo
Aplicar `docs/ECONOMIA.md` por fases, todo local sin deploy a produccion. Esta sesion: commit local de Fases 3-4 (hecho) y Fase 5 completa (Blackjack + Roulette) sin commitear. Sin push ni deploy hasta autorizacion del usuario.

## Estado actual
### Funciona
- `pnpm -r build` en verde (exit 0).
- Commit local `308ad7e` ("fase 3-4: la casa ahora tiene crash, mines y la moneda para arriba") con la engine de minijuegos + GifEngine + quicks + higher-lower + crash + mines. NO pusheado.
- Fase 5 escrita (sin commit, esperando siguiente mensaje):
  - `apps/bot/src/modules/economy/games/cards.ts`: helper de cartas (drawCard, handLabel, handValue con ases 11/1, isBlackjack), sin emojis (palos en texto).
  - `BlackjackGame.ts`: crupier se planta en 17, botones Pedir/Plantarse/Doblar (doble solo con 2 cartas y saldo, debita otro GAME_WAGER y duplica `betCoins` de la sesion + DB), pago 1:1 (bet*2), blackjack natural 1.5:1 (bet*2.5), push devuelve (REFUND), double-bust SIEMPRE pierde el jugador (`compareHands` chequea la quiebra del jugador primero).
  - `RouletteGame.ts`: un solo cero, tipos ROJO/NEGRO/PAR/IMPAR/BAJA/ALTA/NUMERO (pagos 1:1 o 35:1 => bet*2 / bet*36), animacion de giro con 2 edits de ~650ms y GIF, el edge sale del cero (no aplica houseEdgePercent).
  - `MinigameEngine.ts`: `GameContext` ahora expone `economy` (EconomyService) y `reply` (ephemeral para botones); `bet` paso a getter sobre `session.betCoins` (refleja el doble del blackjack).
  - Comandos `/blackjack` y `/roulette` (tipo con choices + numero requerido si NUMERO) en games.ts, juegos registrados en services.ts.
- Smoke test de blackjack y roulette (temporal, borrado): 13 PASS / 0 FAIL (hits hasta resolver, pago valido 0/1x/2x, wallet consistente, doble con apuesta duplicada en el record y wallet, roulette rojo 2x/0 y numero 36x/0, animacion con 2+ edits).

### Sin probar
- En Discord real: `/blackjack /roulette` en Central Dev Tests (BOT_PROFILE=test). La animacion de ruleta y los GIFs dependen de GIPHY_API_KEY.
- Fases 6+ (fishing, trivia, dungeon, negocios pasivos, leaderboards, API routes, dashboard Economy).

## Archivos en vuelo
- Nuevos: `apps/bot/src/modules/economy/games/{cards,BlackjackGame,RouletteGame}.ts`.
- Modificados: `apps/bot/src/modules/economy/MinigameEngine.ts`, `apps/bot/src/commands/games.ts`, `apps/bot/src/services.ts`, `memory.md`, `handoff.md`.

## Cambios de sesion
- Commit local 308ad7e (Fases 3-4).
- Fase 5: blackjack + roulette + helper de cartas + economy/reply en el GameContext + getter de bet.

## Intentos fallidos
- Primer BlackjackGame: import de prisma al final del archivo (compila por hoisting pero feo) y `ctx.bet` quedaba como snapshot viejo tras doblar -> reescrito usando `ctx.session.betCoins` y luego getter en el engine.
- Smoke doblar sin saldo: la mano resolvia como blackjack natural al azar y saltaba el caso -> el caso queda cubierto por el guard canAfford + reply (no probado directamente, solo por codigo).
- Review: `compareHands` pagaba WIN si el crupier quiebra antes de chequear la quiebra del jugador (doble quiebra tras doblar pagaba 2x) -> chequeo de quiebra del jugador primero.

## Siguiente paso
Probar los minijuegos nuevos en Central Dev Tests (levantar API+bot de pruebas + web) y, cuando el usuario lo autorice, commit con humor + push a main.
