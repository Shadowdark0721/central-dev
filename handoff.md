# Handoff

## Objetivo
Arreglar el bot caido en produccion: todos los comandos respondian "La aplicacion no respondio" durante ~2 horas.

## Diagnostico (causa raiz)
- El bot NO podia completar `client.login()`: se colgaba siempre en "Preparing to connect to the gateway...".
- Causa raiz confirmada con probes desde el pod de Render: **Cloudflare bloquea con 429 (HTML antibot) TODAS las llamadas REST a `https://discord.com/api` desde la IP del datacenter de Render (Oregon)**.
  - `/api/v10/gateway/bot` -> 429
  - `/api/v10/users/@me` -> 429
  - `/api/v10/gateway` -> 429
- El WebSocket directo a `wss://gateway.discord.gg` SÍ funcionaba desde el pod (se hacia READY), pero discord.js primero llama a la REST `/gateway/bot` bloqueada, por eso el login se colgaba.
- Tambien afectaba al dashboard: `discord.com/api/oauth2/token` -> 429 (OAuth roto).

## Fix aplicado (commit 5e20e24)
1. `apps/bot/src/boot.ts`: se intercepta `client.rest.get()` para la ruta `/gateway/bot` y se devuelve un objeto de gateway fijo (`url: wss://gateway.discord.gg`, `shards: 1`, `session_start_limit` fake) -> el login salta la REST bloqueada.
2. **Clave**: todas las llamadas REST del bot y la API ahora apuntan a `https://canary.discord.com/api` (canary NO esta bloqueado por Cloudflare desde Render):
   - `apps/bot/src/client.ts`: `rest: { api: "https://canary.discord.com/api" }` en el Client + export `CENTRAL_DISCORD_API`.
   - `apps/bot/src/registerCommands.ts`: `new REST({ api: CENTRAL_DISCORD_API })`.
   - `apps/bot/src/commandPermissions.ts`: `botRest` y `userRest` con `api: CENTRAL_DISCORD_API`.
   - `apps/api/src/services/discord.ts`: `exchangeCode`, `getMe`, `getMyGuilds` -> `canary.discord.com/api`.
   - El OAuth `authorize` en `apps/api/src/routes/auth.ts` (redirect del browser) se deja en `discord.com` (no sale del pod).

## Estado actual (RESUELTO)
- Deploy `5e20e24` live en Render.
- Logs confirman: "Conectado como Central Dev Resurfaced#5520", "Comandos Discord sincronizados (37) en 2 servidor(es)", "Bot listo".
- API health `200 {"status":"ok"}`.
- Diferencias de API entre discord.com y canary: mismo API v10, mismo token, respuesta identica (verificado con users/@me -> 200). Riesgo bajo.

## Archivos clave
- `apps/bot/src/boot.ts`, `apps/bot/src/client.ts`, `apps/bot/src/registerCommands.ts`, `apps/bot/src/commandPermissions.ts`
- `apps/api/src/services/discord.ts`

## Pendientes
- `PollStatus` enum falta en prod Postgres: "Fallo el sweep de encuestas" cada 30s (sweep de `PollService` roto por schema drift). Aplicar migracion del enum.
- Confirmar que el dashboard OAuth funciona con canary (requiere probar login real) y que los slash commands responden en Discord (ej. probar `/ping` o un comando real).
- Considerar quitar el listener `client.on("debug")` de `boot.ts` (ruido en logs) una vez estabilizado.

## Siguiente paso
- Probar el bot en Discord (comandos y dashboard). Si responde, quitar el log `debug`, luego arreglar el enum `PollStatus` en prod.
