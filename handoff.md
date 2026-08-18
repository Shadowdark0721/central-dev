# Handoff

## Objetivo
Agregar un comando de moderacion para borrar mensajes de un usuario especifico, eligiendo el usuario y la cantidad.

## Estado actual
### Funciona
- Fase anterior (bot caido por Cloudflare 429 desde Render): canary.discord.com + skip `/gateway/bot`. Deploy `5e20e24` / handoff commiteado `69896bd`.

### No funciona
- Sweep de encuestas en prod: falta enum `PollStatus` en Postgres.

### Sin probar
- `/mod limpiar usuario:<user> cantidad:<1-100>` en Discord (local y prod). El slash no aparece hasta que el bot sincronice comandos al boot (redeploy o `pnpm bot:deploy`).
- Dashboard OAuth via canary.
- Listener `client.on("debug")` en `boot.ts` sigue haciendo ruido en logs.

## Archivos en vuelo
- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/modules/moderation/ModerationService.ts`

## Cambios de sesion
- `apps/bot/src/commands/moderation.ts` — subcomando `/mod limpiar` con opciones `usuario` (required) y `cantidad` (1-100). Mismo gate `isGuildAdmin` que `/mod purge`.
- `apps/bot/src/modules/moderation/ModerationService.ts` — `purgeUser`: recorre hasta 1000 mensajes del canal, junta los del usuario (<14 dias), `bulkDelete`, audit `MOD_PURGE_USER`.
- `handoff.md` — reescrito.

## Intentos fallidos
- Ninguno en esta fase. El grafo estaba viejo (purge apuntaba a muteGlobal); se reindexo `C-Central-Dev` en modo fast.

## Siguiente paso
Probar `/mod limpiar` en Discord despues de que el bot sincronice el slash (redeploy Render o deploy local de comandos).
