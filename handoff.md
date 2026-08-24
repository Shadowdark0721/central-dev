# Handoff

## Objetivo
Sistema de voto-ban comunitario: comando `/voto-ban`, embed con votos y jueces, dashboard de config y votaciones activas.

## Estado actual
### Hecho
- Modelos `BanVote`, `BanVoteBallot`, `BanVoteJudgeRole` + campos `banVote*` en `Guild`.
- `BanVoteService`: embed decorado, botones a favor / ban directo juez, ban al umbral o por juez.
- Comando `/voto-ban iniciar|cancelar|listar` (staff ban para iniciar/cancelar).
- Dashboard Moderacion > tab "Voto ban" (config + cancelar activas).
- API `GET/DELETE /api/guilds/:guildId/ban-votes`.
- Sync permisos Discord: `voto-ban` en `MOD_STAFF_COMMAND_NAMES`.

### No funciona
- Nada confirmado tras deploy.

### Sin probar
- Redeploy Render + schema prod (Management API / SQL).
- `/voto-ban iniciar`, votos en embed, ban por umbral, ban directo juez.
- Dashboard: guardar jueces/canal y cancelar votacion activa.

## Archivos en vuelo
- `apps/bot/src/modules/moderation/BanVoteService.ts`
- `apps/bot/src/commands/banVote.ts`
- `apps/bot/src/banVote.ts`
- `apps/web/src/pages/ModeracionPage.tsx`
- `packages/db/prisma/schema*.prisma`
- migraciones `20260824000000_ban_vote`

## Cambios de sesion
- Feature voto-ban end-to-end (bot + API + dashboard).

## Intentos fallidos
- `pnpm db:generate` desde scripts root no emitio salida; prisma directo desde root si funciono.

## Siguiente paso
Aplicar schema en Supabase prod, redeploy, probar `/voto-ban` y tab Voto ban del dashboard.
