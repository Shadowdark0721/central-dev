# Handoff

## Objetivo
Solo roles de revisar/anunciar del dashboard (y owner `1451323308871254138`) pueden usar postulacion; menus Apps ocultos al resto.

## Estado
Codigo listo local (sin push):
- `canReviewApplications` / `canAnnounceApplications`: sin ManageGuild/AdminRole; solo roles DB + owner.
- `isOwnerUser` tambien en `isGuildAdmin`.
- Comandos `/postulacion` y Apps con `defaultMemberPermissions(0n)`.
- OAuth scope + token en memoria; al guardar roles de postulacion sincroniza permisos Discord.
- Hints dashboard actualizados.

## Archivos en vuelo
- `packages/shared/src/constants.ts`
- `apps/bot/src/util/admin.ts`
- `apps/bot/src/commands/application.ts`
- `apps/bot/src/commandPermissions.ts`
- `apps/bot/package.json`
- `apps/api/src/services/discordTokenStore.ts`
- `apps/api/src/routes/auth.ts`
- `apps/api/src/routes/guilds.ts`
- `apps/web/src/pages/PostulacionesPage.tsx`
- `memory.md` / `handoff.md`

## Intentos fallidos
Ninguno.

## Siguiente paso
Commit+push. Tras deploy: re-login al dashboard (nuevo scope) y Guardar en Postulaciones para sincronizar quien ve los comandos.
