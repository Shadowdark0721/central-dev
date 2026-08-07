# Handoff

## Objetivo
Aplicar `docs/ECONOMIA.md` por fases, todo local sin deploy a produccion. Esta sesion: commit local de Fase 5 (hecho) y Fases 6-7 completas (Fishing, Trivia, Dungeon, Negocios pasivos, Leaderboards) sin commitear. Sin push ni deploy hasta autorizacion del usuario.

## Estado actual
### Funciona
- `pnpm -r build` en verde (exit 0).
- Commit local `941f073` ("fase 5: blackjack con doble o nada y ruleta que nunca duerme") con Blackjack + Roulette + helper de cartas + `economy`/`reply` en el GameContext + getter de `bet`. NO pusheado.
- Fases 6-7 escritas (sin commit, esperando siguiente mensaje):
  - `apps/bot/src/modules/economy/games/FishingGame.ts`: picada random 2-6s (tick 500ms), boton Atrapalo con ventana de 3s, pez por rareza ponderada, `FishCatch` + menu Conservar/Vender. Tras atrapar re-registra un tick no-op (fix de la review: el tick stale con estado en memoria resolvia la sesion como perdida mientras el jugador decidiia).
  - `apps/bot/src/modules/economy/games/TriviaGame.ts`: pregunta random de la DB, botones A-D, timer 20s con tick 1s, paga `reward`.
  - `apps/bot/src/modules/economy/games/DungeonGame.ts`: 5 etapas por turnos, dificultad por `dungeonLevel`, Atacar/Defender/Huir/Usar llave, eventos aleatorios, boss da 3+lvl gemas y sube dungeonLevel.
  - `apps/bot/src/modules/economy/BusinessService.ts`: comprar/mejorar + sweep perezoso de pagos por ciclos.
  - `apps/bot/src/modules/economy/LeaderboardService.ts`: top con periodos WEEKLY/MONTHLY filtrando por actividad en el ledger.
  - Wiring: `services.ts` (2 servicios + 3 juegos registrados), `games.ts` (`/fishing /trivia /dungeon` con guard de datos sembrados), `economia.ts` (subcommand group `businesses list|buy|upgrade` + opcion `periodo` en leaderboard).
- Smoke test temporal (borrado): 26 PASS / 0 FAIL (fishing picada-atrapa-vende, trivia correcta, dungeon 5 etapas + boss con gemas y payout, negocio compra-sweep-upgrade, leaderboard semanal). Mini-test del fix del tick de fishing: 7 PASS / 0 FAIL (la sesion sigue ACTIVE 4s despues de atrapar y se puede vender).

### Sin probar
- En Discord real: `/fishing /trivia /dungeon` y `/economia businesses` en Central Dev Tests (BOT_PROFILE=test). Los GIFs dependen de GIPHY_API_KEY.
- Fase 8: API routes + pagina Economy (dashboard) + herramientas admin + ampliar simulateFlow.

## Archivos en vuelo
- Nuevos: `apps/bot/src/modules/economy/games/{FishingGame,TriviaGame,DungeonGame}.ts`, `apps/bot/src/modules/economy/{BusinessService,LeaderboardService}.ts`.
- Modificados: `apps/bot/src/services.ts`, `apps/bot/src/commands/games.ts`, `apps/bot/src/commands/economia.ts`, `memory.md`, `handoff.md`.

## Cambios de sesion
- Commit local 941f073 (Fase 5).
- Fases 6-7: fishing, trivia, dungeon, negocios pasivos, leaderboard con periodos.

## Intentos fallidos
- Builder de `/economia`: el `addStringOption` del periodo quedo encadenado dentro del option del criterio (TS2339) y luego un `),` extra (TS1128) -> movido al nivel del subcomando.
- Smoke test fishing: manipular `biteAt` en la DB no dispara el tick (el tick lee `ctx.session.state` en memoria, no la DB) y datos residuales entre runs (el rm de la DB no siempre limpiaba) -> polling de la picada natural + limpieza programatica de tablas economy al inicio del test.
- Review (CRITICO corregido): el tick de fishing quedaba stale tras atrapar (contexto original vs contexto nuevo del boton) y a los ~3s de la picada resolvia la sesion como GAME_LOSS mientras el jugador decidiia -> `ctx.tick` no-op de 60s al atrapar; validado con espera de 4s antes de vender.

## Siguiente paso
Probar los juegos y negocios en Central Dev Tests y, cuando el usuario lo autorice, commit con humor + push a main.
