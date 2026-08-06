# Handoff

## Objetivo

Construir `central-dev`, un monorepo TypeScript que controla un servidor de Discord (sistema de tickets + autoroles), con bot discord.js, API Fastify y dashboard React, desplegado en Render con base de datos Supabase.

## Estado actual

### Funciona
- Repo privado creado en GitHub (`ShadowDark696/central-dev`), git local + remote en `main`.
- Fundacion del monorepo: `pnpm-workspace.yaml`, `package.json` raiz, `tsconfig.base.json`, `.npmrc` (ignore-scripts), `.gitignore`, `.gitleaks.toml`, `.env.example`.
- `.env` local con secretos reales (gitignore, no se sube).
- `packages/db`: schema Prisma completo (Guild, AdminRole, TicketReason, Ticket, TicketMessage, GuildJoinRole, ReactionRoleMessage, ReactionRoleEntry, DashboardUser, AuditLog), `prisma.config.ts`, migracion inicial SQLite aplicada, cliente generado.
- `AGENTS.md`, `memory.md` creados.

### No funciona
- Nada del bot/API/web construido aun.

### Sin probar
- Bot contra servidor real (falta Guild ID, rol de moderacion, invitar bot).
- Migracion contra Supabase.
- Deploy en Render.

## Archivos en vuelo

- `c:\Central Dev\packages\db\prisma\schema.prisma` — estable (migracion init aplicada).
- `c:\Central Dev\packages\db\prisma.config.ts` — estable.
- `c:\Central Dev\.env` — secreto, no subir.

## Cambios de sesion

- Se leyeron las reglas globales de Cursor y se creo `AGENTS.md` que obliga a leerlas.
- Se elimino la clave `prisma` deprecada del `packages/db/package.json` y se migro a `prisma.config.ts` (error del warning que pedia el usuario).
- Se creo `.npmrc` con `ignore-scripts=true` (regla pnpm-only) y se quito el `postinstall` de prisma.
- Se actualizo el plan (`central_dev_architecture_c4451ff3`) con reglas globales, autoroles y estado de fundacion.
- Se crearon `memory.md` y `handoff.md`.

## Intentos fallidos

- Enfoque: `adminRoleIds String[]` en SQLite | Resultado: P1012 | Por que: SQLite no soporta listas de primitivos; se reemplazo por modelo `AdminRole`.
- Enfoque: definir `datasource.url` solo en `prisma.config.ts` | Resultado: P1012 | Por que: el validador exige `url = env(...)` en el schema; Prisma 6 inyecta el env desde `.env` de la raiz igualmente.

## Siguiente paso

Esperar aprobacion del usuario para construir `apps/bot` (tickets + autoroles).
