# Handoff

## Objetivo

Construir `central-dev`, un monorepo TypeScript que controla un servidor de Discord (sistema de tickets + autoroles), con bot discord.js, API Fastify y dashboard React, desplegado en Render con base de datos Supabase. Todo configurable en runtime, nada fijo. Dos entornos: prod y staging (bots de Discord separados, misma base de codigo).

## Estado actual

### Funciona
- Repo privado `ShadowDark696/central-dev` en GitHub, git local + remote en `main`.
- Fundacion del monorepo: `pnpm-workspace.yaml`, `package.json` raiz, `tsconfig.base.json`, `.npmrc` (ignore-scripts), `.gitignore`, `.gitleaks.toml`, `.env.example`, `AGENTS.md`, `memory.md`, `handoff.md`.
- `.env` local con secretos reales (gitignore).
- `packages/db`: schema Prisma completo (Guild, AdminRole, TicketReason, Ticket, TicketMessage, GuildJoinRole, ReactionRoleMessage, ReactionRoleEntry, DashboardUser, AuditLog), `prisma.config.ts`, migracion inicial SQLite aplicada, cliente generado.
- MCP de UptimeRobot: arreglado en `C:\Users\Usuario\.cursor\mcp.json` (launcher `mcp-remote` + API key). Pendiente de que el usuario recargue MCP en Cursor para verificar.
- Otro agente (freebuff) esta construyendo en paralelo `apps/bot`, `apps/api` y `apps/web` en el mismo workspace.
- Bot de test (staging) creado: App ID `1534792803966648320`, token y secret guardados en `.env` local como `TEST_*`.

### No funciona
- Verificar que la construccion de freebuff compila (no probado aun).

### Sin probar
- Reconexion del MCP de UptimeRobot tras el fix (necesita recargar Cursor).
- Bot contra servidor real.
- Migracion contra Supabase.
- Deploy en Render.

## Archivos en vuelo

- `C:\Users\Usuario\.cursor\mcp.json` — modificado (fix uptimerobot).
- `c:\Central Dev\packages\db\prisma\schema.prisma` — estable (migracion init aplicada).
- `c:\Central Dev\.env` — secreto, no subir.

## Cambios de sesion

- Se recibio el bot de test (staging): App ID `1534792803966648320`, token/secret guardados en `.env` como `TEST_*`. IDs no sensibles agregados a `memory.md` y al plan.
- Se definio la estrategia de entornos: dos bots de Discord (prod y test), mismo codigo, config por env. Documentado en el plan (seccion 10b).
- Se leyo `handoff.md`, `memory.md` y reglas globales al inicio.
- Se diagnostico el MCP de UptimeRobot: el endpoint responde bien a `initialize` y `tools/list` con la API key, pero Cursor tiene un bug conocido (ignora headers cuando el servidor expone OAuth discovery). Se cambio la config a `mcp-remote` + header Bearer, que es el fix oficial de UptimeRobot para Cursor.
- Se actualizo `memory.md` (pendientes del usuario resueltos; todo configurable).
- Se reescribio `handoff.md`.

## Intentos fallidos

- Enfoque: `adminRoleIds String[]` en SQLite | Resultado: P1012 | Por que: SQLite no soporta listas de primitivos; se reemplazo por modelo `AdminRole`.
- Enfoque: definir `datasource.url` solo en `prisma.config.ts` | Resultado: P1012 | Por que: el validador exige `url = env(...)` en el schema; Prisma 6 inyecta el env desde `.env` de la raiz igualmente.
- Enfoque: probar `Start-Process` con redireccion stdio para el launcher mcp-remote | Resultado: fallo de parametro en PowerShell | Por que: `RedirectStandardInput` con rutas con espacio; la config directa del endpoint ya confirmo que la API key es valida.

## Siguiente paso

Esperar que el usuario recargue MCP en Cursor y aprobar construccion de `apps/bot` (tickets + autoroles).
