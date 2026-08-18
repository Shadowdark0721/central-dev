# Handoff

## Objetivo
Moderacion ampliada: picker de miembros en apodos forzados (dashboard), `/mod mute-varios` y `/mod mute-global`.

## Que se hizo
- `guildResources` devuelve `members` (fetch hasta 1000, nombre, username, avatar).
- `DiscordPicker` soporta `kind="member"` con avatar y busqueda por nombre/usuario.
- Dashboard apodos forzados: selector de miembro del servidor en lugar de ID manual.
- `ModerationService.muteMany` (hasta 10 usuarios) y `muteGlobal` (timeout a todos, con log y audit).
- Slash: `/mod mute-varios` (usuario + usuario2..10), `/mod mute-global` (confirmacion con botones 30s).

## Estado actual
- Build local OK (shared/bot/api/web).
- Commit pendiente de push a `main` para Render auto-deploy.
- Apodos forzados de fase anterior ya en prod (tabla `ForcedNick` aplicada).

## Archivos clave
- `apps/bot/src/guildResources.ts`, `apps/bot/src/commands/moderation.ts`, `ModerationService.ts`
- `apps/web/src/components/DiscordPicker.tsx`, `ModeracionPage.tsx`

## No probado
- `/mod mute-varios` y `/mod mute-global` en Discord post-deploy.
- Picker de miembros en dashboard prod (requiere bot online).
- Redeploy de slash commands (`pnpm bot:deploy` en Render o local contra prod).

## Siguiente paso
- Tras deploy: `pnpm bot:deploy` si los subcomandos nuevos no aparecen; probar mute-varios, mute-global y tab apodos con picker.
