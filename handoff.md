# Handoff

## Objetivo

Mejora integral de Central Dev (plan `central_dev_mejora_extrema_882d7551.plan.md`): auto-setup del bot, transcripciones con adjuntos/avatares en HTML y TXT, autoroles publicables desde el dashboard y rediseno de la UI. Codigo listo y desplegado; pendiente la verificacion con Discord real.

## Estado actual

### Funciona
- Build total en verde (`pnpm -r build`). Deploy LIVE en Render (commit `285b4e3`): `/api/health` 200, ruta `/setup` activa (401 sin sesion), tipografia Sora en el HTML.
- Migracion de prod aplicada via Supabase Management API (columnas aditivas en `TicketMessage` y `ReactionRoleMessage`).
- Auto-setup, transcripciones .html/.txt con adjuntos y avatares, autoroles publicables desde el dashboard, rediseno de UI: implementados (ver commits `12da742` a `285b4e3`).
- Comandos slash REGISTRADOS en el servidor de pruebas: `GET /applications/1534781480939688138/guilds/1534393063961788476/commands` devuelve `ticket`, `autorole`, `setup`.
- `DISCORD_GUILD_ID=1534393063961788476` seteado en `.env` (servidor "Central Dev Tests", unico donde esta el bot, con permisos completos).
- Fix: script raiz `bot:deploy` ya funciona (`pnpm --filter @central-dev/bot run deploy`; antes chocaba con el comando nativo `pnpm deploy`). Commit `40defe6`.

### No funciona / pendiente de probar
- Ejecutar `/setup` en Discord (falta confirmar que el bot de Render esta online: log "Bot listo" en Render; si `/setup` no responde, el bot no conecto).
- Flujo real completo: abrir/cerrar ticket con transcripcion, reaction roles, login del dashboard.
- `RENDER_API_KEY` del `.env` es de otra cuenta: no se pueden leer logs/deploys por API; mirarlos en el dashboard de Render.

### Sin probar
- Transcripciones con adjuntos reales en produccion.
- Reaction roles creando mensaje desde el dashboard en un servidor real.

## Archivos en vuelo

- `.env` (gitignored): `DISCORD_GUILD_ID` actualizado con el ID del servidor de pruebas.
- Ningun archivo de codigo pendiente de commit.

## Cambios de sesion

- Desplegados los 3 comandos slash en el servidor de pruebas via `pnpm run deploy` (apps/bot) con token de produccion.
- Fix `package.json` raiz: `bot:deploy` ahora corre con `run deploy`.

## Intentos fallidos

- `pnpm bot:deploy` (script raiz) | ERR_PNPM_INVALID_DEPLOY_TARGET | `pnpm --filter ... deploy` invoca el comando nativo `pnpm deploy`. Solucion: agregar `run` al script.
- Conectar al pooler de Supabase desde esta red | P1001 en puertos 5432/6543 | Puerto de DB bloqueado; la Management API de Supabase (HTTPS) funciona.
- `RENDER_API_KEY` para monitorear deploys | 404 / `[]` | La key es de otra cuenta.

## Siguiente paso

Confirmar que el bot esta online en Render (logs: "Bot listo"), ejecutar `/setup` en "Central Dev Tests" y correr el checklist: abrir ticket, cerrar y verificar transcripcion .html/.txt, reaction roles, login del dashboard.
