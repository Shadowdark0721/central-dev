# Handoff

## Objetivo

1. Arreglar `/voto-ban listar` (registrarlo o borrar la rama muerta) y revisar si habia mas subcomandos muertos en el resto de comandos.
2. Exponer `cantidad` en `/economia leaderboard` y `/top`.

## Resultado

`/voto-ban listar` no estaba muerto: el builder lo registra (`addSubcommand` en `apps/bot/src/commands/banVote.ts`), el handler lo atiende y el guild prod lo tiene registrado con `iniciar`, `cancelar` y `listar`. La nota del handoff anterior era incorrecta, no hubo nada que borrar ni registrar.

Barrido de subcomandos muertos: compare el arbol registrado en el guild prod contra los `if (subcommand === ...)` / `getSubcommandGroup()` de cada comando. Todos los subcomandos registrados tienen rama y no sobra ninguna:

- `actividad`: ver, setup.
- `autorole`: join, reaction{create,add,remove}.
- `economia`: 13 subcomandos + businesses{list,buy,upgrade}.
- `economia-admin`: grant, revoke, adjust, reset, game, item{give,take}.
- `foro-aviso`: iniciar, cancelar, listar (listar es el fallback del handler).
- `mod`: ban, kick, mute, warn, mute-varios, mute-global, unmute, warnings, warn-remove, purge, clear + apodo, forcemute, foroforzado, foropurge con sus acciones.
- `postulacion`: aprobar, rechazar, cancelar-decision, recibida, convertir-staff, convertir-middleman, anunciar, terminar.
- `reputacion`: ver, registrar, evidencia, revocar, vouch, listar, enlace.
- `sorteo`: crear, listar, cancelar, reroll.
- `sugerencia`: crear, aprobar, rechazar, listar, setup.
- `tag`: ver, crear, editar, borrar, listar.
- `ticket`: panel, close, claim, unclaim, reopen, add, remove.
- `voto-ban`: iniciar, cancelar, listar.

## Cambios

- `/economia leaderboard` acepta `cantidad` (1-25, default 10) y lo pasa a `leaderboardService.top` y a `economyService.getLeaderboard`.
- `/top` acepta `cantidad` (1-25, default 10) y lo pasa a `xpService.leaderboard`.

## Estado

- `pnpm --filter @central-dev/bot build` exit 0 con los dos cambios.
- Sin probar en Discord: falta el redeploy y el registro de comandos del boot para ver `cantidad` en el cliente.

## Siguiente paso unico

- Tras el deploy, confirmar en Discord que `/economia leaderboard` y `/top` muestran `cantidad` y que el ranking respeta el valor.
