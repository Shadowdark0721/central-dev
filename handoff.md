# Handoff

## Objetivo
Ronda de 8 sistemas nuevos pedidos por el usuario (AutoMod, Niveles y XP, Apelaciones, Encuestas, Tags, Contadores de voz, Exports+tema del dashboard, Sorteos con requisitos). Fase implementada, validada y lista para commit+push+deploy.

## Que se hizo
- Schema: migracion `20260816000000_new_systems` (SQLite + Postgres) con `LevelRole`, `AutomodRule`, `Poll`/`PollVote`, `GuildTag`, `Appeal`, `VoiceCounter` y campos en `Guild` (xpEnabled/xpCooldownSec/xpAnnounceChannelId/automodEnabled), `MemberStats` (xp/level) y `GuildGiveaway` (requiredRoleId/minLevel). ALTERs aplicados en prod via Management API (7 tablas verificadas).
- Bot: `XpService` (+ /rank /top), `AutomodService` (palabras/invites/flood/CAPS con DELETE/WARN/TIMEOUT), `PollService` (sweep + botones), `TagService` (/tag), `AppealService` (/apelar con ticket interno y razon auto-creada "Apelacion"), `VoiceCounterService` (sync 60s), requisitos en GiveawayService. Bridge `community.ts` + package.json export.
- API: `apps/api/src/routes/community.ts` (xp/automod/tags/polls/appeals/voice-counters + exports CSV/JSON con escape anti-formula). Registrada en index.ts.
- Web: paginas `niveles`/`automod`/`tags`/`encuestas`/`apelaciones`/`contadores`, exports en Auditoria/Staff/Tickets/Economia, requisitos en GiveawaysPage, tema claro/oscuro (data-theme + toggle localStorage).
- simulateFlow: seccion `sistemas` con 34 checks (xp+rol, automod, tags, encuesta+voto+sweep, apelacion+ticket, contadores, sorteo con requisitos).

## Estado actual
- `pnpm -r build` OK (5 paquetes).
- Simulador: 220 PASS / 0 FAIL (antes 186; +34 de sistemas).
- `pnpm audit`: limpio.
- Smoke test API: xp/automod/export sin sesion 401, servidor sin errores.
- Fixes de review aplicados: cache de reglas/config (60s), sin regex de admin en automod, botones de encuesta en filas de 5, CSV anti-inyeccion, warnedRecently con tope, dead code removido, KICK en enum de appeal.

## No probado
- En vivo contra Discord real: encuestas publicadas con botones, automod eliminando, contadores renombrando canales de voz, /apelar abriendo el ticket.

## Archivos en vuelo
- Todo sin commitear (schema, bot, api, web, sim, memory, handoff + scripts/prod-migration-new-systems.json y verify-tables.json temporales).

## Siguiente paso
- Commit+push de la fase (regla git-phase-commits), verificar deploy en Render (automatico al push) y smoke test de prod. Borrar los JSON temporales de scripts/ del repo.
