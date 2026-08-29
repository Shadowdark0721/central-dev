# Handoff

## Objetivo
Implementar los 3 sistemas de moderacion solicitados: Force Mute persistente, Foro Forzado (renombrado persistente) y Auto-borrado de foros/hilos por usuario.

## Estado actual
### Hecho
- Modelos `ForcedMute`, `ForcedForumName` y `ForumPurgeTarget` agregados a `schema.prisma` y `schema.postgres.prisma`.
- Tablas creadas en SQLite local (`pnpm db:push`) y en Supabase Postgres produccion via Management API.
- Servicios creados: `ForcedMuteService.ts`, `ForcedForumService.ts`, `ForumPurgeService.ts` en `apps/bot/src/modules/moderation/`.
- Servicios instanciados y exportados en `apps/bot/src/services.ts`, arrancados en `apps/bot/src/boot.ts`.
- Eventos integrados en `apps/bot/src/events/index.ts` (`GuildMemberUpdate`, `ChannelUpdate`, `ThreadUpdate`, `ThreadCreate`).
- Subcomandos agregados a `/mod`:
  - `/mod forcemute aplicar|liberar|listar`
  - `/mod foroforzado forzar|liberar|listar`
  - `/mod foropurge activar|desactivar|listar`
- `pnpm build` ejecutado exitosamente sin errores de TypeScript en ningun paquete.
- `memory.md` actualizado con las decisiones estables.

### No funciona / sin confirmar
- Confirmacion en vivo del usuario en Discord de los 3 nuevos comandos tras deploy.

### Sin probar
- Prueba en vivo con cuentas reales en Discord de desmuteo externo y renombrado de foros.

## Archivos en vuelo
- `packages/db/prisma/schema.prisma`
- `packages/db/prisma/schema.postgres.prisma`
- `apps/bot/src/modules/moderation/ForcedMuteService.ts`
- `apps/bot/src/modules/moderation/ForcedForumService.ts`
- `apps/bot/src/modules/moderation/ForumPurgeService.ts`
- `apps/bot/src/services.ts`
- `apps/bot/src/boot.ts`
- `apps/bot/src/events/index.ts`
- `apps/bot/src/commands/moderation.ts`
- `scripts/apply-new-moderation-prod.mjs`
- `memory.md` / `handoff.md`

## Cambios de sesion
- Creacion de comandos y listeners para Force Mute, Foro Forzado y Forum Purge.

## Intentos fallidos
- (ninguno)

## Siguiente paso
- Realizar commit y push a `main` para desplegar a produccion en Render.
