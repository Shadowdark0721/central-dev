# Handoff

## Objetivo

Barrer los servicios del bot buscando parametros que ningun comando expone, como paso con `avisar` en `/mod ban`, y arreglar los que aparecieran.

## Resultado del barrido

No aparecio otro caso. `ban.notify` era el unico flag de comportamiento que el servicio aceptaba y el slash nunca mandaba. Metodo: saque del grafo de codebase-memory las 90 firmas de `apps/bot/src/modules/**` con parametros opcionales o con default (`?:` o ` = `), las cruce con las 18 hojas de comandos y con lo que hoy esta registrado en el guild prod, y despues lei cada call site dudoso.

Casos revisados y descartados:

- `ActivityService.syncDefaultRoles(guildId, { assignMembers })`: `runSetup` ya pasa `assignMembers: true`.
- `GhostPingService.enable(..., content?)`: `/molestar activar` ya expone `mensaje` y lo pasa.
- `ForcedMuteService.force(..., reason?)`: `/mod forcemute aplicar` pasa `razon`.
- `ForumDeleteWarningService.startWarning(..., reason?)`: `/foro-aviso iniciar` pasa `motivo`.
- `ShopService.buy/sell/grantItem/takeItem(..., qty = 1)`: `/economia buy|sell` pasan `cantidad`.
- `ApplicationService.convertByChannel(..., kind)`: dos subcomandos (`convertir` y `convertir-middleman`).
- `ForumClassifierService.revalidate(thread, dry = false)`: `/foro-revisar simular` pasa `dry`.
- `ModerationService.purgeFiltered(options)`: `runPurge` llena todas las claves.
- `BanVoteService.create`: no tiene parametros opcionales.
- `EconomyService.getTransactions`, `ShopService.logUse`, `ReviewService.actionRow`, `DeletedMessagesService.saveRecord`, `ReputationService.listEntries|listVouches|publicLog`, `SeasonalEventService.create`, `BackupService.createSchedule`, `VoiceCounterService.setup`: los usa la API/dashboard, no hay comando de por medio.

Anomalias aparte, no arregladas porque no son el mismo patron:

- `/voto-ban` tiene la rama `listar` en el handler pero el builder no registra ese subcomando, asi que es inalcanzable.
- `/economia leaderboard` y `/top` fijan el limite en 10 aunque el servicio acepta `limit`.

## Estado

- Sin cambios de codigo en esta fase; solo este handoff.
- Las fases anteriores siguen desplegadas: `dias` 0-7, `avisar` en `/mod ban`, presets por token, `TempBanService` con reconcile de una pasada.
- Nota de entorno: `C:\Users\Usuario\.cursor\rules\` no existe en esta maquina, asi que las reglas globales se siguieron por el resumen de `AGENTS.md` y `memory.md`.

## Siguiente paso unico

- Decidir si se exponen los limites de leaderboard (`cantidad` en `/economia leaderboard` y `/top`) o si se borra la rama muerta `listar` de `/voto-ban`.
