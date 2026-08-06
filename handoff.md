# Handoff

## Objetivo

Construir `central-dev`, un monorepo TypeScript que controla un servidor de Discord (sistema de tickets + autoroles), con bot discord.js, API Fastify y dashboard React, desplegado en Render con base de datos Supabase. El plan `central_dev_architecture_c4451ff3.plan.md` es la guia; se pidio crearlo y ejecutarlo.

## Estado actual

### Funciona
- Monorepo completo: `packages/db`, `packages/shared`, `apps/bot`, `apps/api`, `apps/web`.
- Build total en verde (`pnpm -r build`): db, shared, bot, web (vite) y api (tsc).
- API arranca y responde (smoke test con SQLite temporal): `/api/health` ok, sirve el dashboard compilado (200), `/api/auth/discord` redirige a Discord OAuth, `/api/me` devuelve 401 sin cookie.
- Bot: comandos `/ticket panel|close|claim|reopen` y `/autorole join|reaction create|add|remove`; eventos de panel, reaction roles, entrada y borrado de canal; servicios PanelService/TicketService/TranscriptService/JoinRoleService/ReactionRoleService.
- API: OAuth2 Discord (sin email), JWT en cookie, rutas config/reasons/tickets/summary/transcripts/panel-sync/autoroles.
- Dashboard: login Discord, selector de servidor, KPIs, tickets con filtros, detalle, config con pestanas (general/razones/autoroles), transcripciones.
- Repo en GitHub: 2 commits pusheados a `main` (5baf1ce fundacion, 7f59798 bot+api+web).
- Plan actualizado: todos bot/autoroles/api/web = completed; deploy y tickets quedan pending.
- `.githooks/pre-commit` con gitleaks (no-op si no esta instalado), `core.hooksPath` configurado.

### No funciona
- Nada probado contra Discord real (falta invitar el bot, Guild ID, rol de moderacion).
- Sin migracion ni deploy en Supabase/Render.

### Sin probar
- Bot con token real (login, despliegue de comandos con `pnpm bot:deploy`).
- Flujo completo de tickets y autoroles en un servidor real.
- Migracion Prisma contra Supabase.
- OAuth callback completo (necesita PUBLIC_URL publica).
- Deploy en Render + keep-alive UptimeRobot.

## Archivos en vuelo

- `c:\Central Dev\apps\api\src\server.ts` — fix pendiente de commitear: Fastify v5 no acepta instancia de pino en `logger`; se cambio a `logger: { name: "central-dev-api" }`. El commit 7f59798 sube la version con el bug (crash al arrancar); el fix esta en working tree SIN commitear.
- `c:\Central Dev\.env` — secreto, no subir. Tiene `DISCORD_*` y `TEST_DISCORD_*` (bot de pruebas) y `PUBLIC_URL` placeholder.
- `c:\Users\Usuario\.cursor\plans\central_dev_architecture_c4451ff3.plan.md` — plan con todos actualizados.

## Cambios de sesion

- Se ejecuto el plan: se construyeron `packages/shared`, `apps/bot` (tickets + autoroles), `apps/api` (Fastify + OAuth2) y `apps/web` (React + Tailwind).
- Se instalo `@types/node` en la raiz (faltaba para el tsconfig base).
- Se crearon README.md, `.githooks/pre-commit` y scripts raiz `bot:dev`, `api:dev`, `web:dev`, `bot:deploy`, `db:studio`.
- Se corrigio el build contra discord.js 14.27 (tipos nuevos: `TextBasedChannel` es union sin `send`, `MessageFlags` es enum numerico, `inGuild()` no estrecha `guild`).
- El usuario anadio `TEST_DISCORD_*` a `.env`/`.env.example` (bot de pruebas) durante la pausa de sesion.
- Smoke test de la API en verde; fix del logger de Fastify en working tree.

## Intentos fallidos

- Enfoque: `adminRoleIds String[]` en SQLite | Resultado: P1012 | Por que: SQLite no soporta listas de primitivos; se reemplazo por modelo `AdminRole`.
- Enfoque: `logger: <instancia pino>` en Fastify v5 | Resultado: FST_ERR_LOG_INVALID_LOGGER_CONFIG al arrancar | Por que: v5 solo acepta config object; fix: `logger: { name: "central-dev-api" }`.
- Enfoque: `skipDuplicates: true` en createMany | Resultado: error TS (type never) | Por que: no soportado en SQLite; fix: filtrar IDs existentes antes.
- Enfoque: `fastify-plugin` para el hook de sesion | Resultado: modulo no instalado | Por que: se simplifico a `attachSessionHook(app)` directo en server.

## Siguiente paso

Arrancar la fase de deploy: aprobar el login del MCP de Supabase para crear el proyecto y aplicar la migracion, luego desplegar el web service en Render (con el fix del logger ya commiteado) y crear el monitor keep-alive en UptimeRobot.
