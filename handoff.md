# Handoff

## Objetivo
Picker de miembros incompleto en Blacklist (y resto del dashboard).

## Estado actual
### Hecho
- Causa: `getGuildResources` hacia `members.fetch({ limit: 1000 })` = solo primera pagina.
- Fix: `guild.members.fetch()` completo via intent GuildMembers.
- DiscordPicker: tambien permite ID manual en kind member.

### No funciona
- Nada confirmado tras deploy.

### Sin probar
- Buscar lucas.mp tras redeploy + hard refresh del panel.

## Archivos en vuelo
- `apps/bot/src/guildResources.ts`
- `apps/web/src/components/DiscordPicker.tsx`

## Cambios de sesion
- Roster completo para pickers de miembros.

## Intentos fallidos
- Fallback paginado con `after`: no existe en typings discord.js v14 FetchMembersOptions.

## Siguiente paso
Tras deploy: hard refresh del dashboard y buscar de nuevo.
