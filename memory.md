# Memory — Central Dev

Decisiones estables. Sin secretos. Se actualiza solo con cambios estables.

## Stack

- Monorepo pnpm: `apps/bot` (discord.js), `apps/api` (Fastify), `apps/web` (React+Vite+Tailwind), `packages/db` (Prisma), `packages/shared`.
- TypeScript estricto, ESM, Node 24.
- Base de datos: Prisma 6 con `prisma.config.ts`. SQLite en dev local, Supabase/Postgres en produccion.
- Discord: discord.js v14. Intents: Guilds, GuildMessages, MessageContent (privilegiado), GuildMembers (privilegiado), GuildMessageReactions.
- Auth dashboard: Discord OAuth2 scopes `identify` + `guilds` (sin email).

## Convenciones del workspace

- `packages/db` usa `prisma.config.ts` (no clave `prisma` en package.json). El `.env` vive en la raiz y se carga desde la config.
- `.npmrc` con `ignore-scripts=true` (regla pnpm-only): `prisma generate` se corre manual con `pnpm --filter @central-dev/db exec prisma generate`.
- Prohibido comentarios en codigo y emojis (regla no-comments-no-emoji). Prohibido npm/yarn, solo pnpm.
- Commits con humor, sin emojis, push a main al llegar el siguiente mensaje (git-phase-commits).
- Secretos solo en `.env` (gitignore) y env vars de Render. Gitleaks en pre-commit.

## IDs de servicios (sin secretos)

- Repo: `github.com/ShadowDark696/central-dev` (privado).
- Discord App ID / Client ID: `1534781480939688138`.
- Supabase Project Ref: `lljiyafofhjqlwkssbdt`.
- URL Supabase: `https://lljiyafofhjqlwkssbdt.supabase.co`.

## Reglas globales de Cursor

Viven en `C:\Users\Usuario\.cursor\rules\*.mdc`. `AGENTS.md` en la raiz del repo apunta a ellas y las resume. Leer al iniciar cada sesion junto con `handoff.md`.

## Pendientes del usuario

- Guild ID del servidor de Discord.
- Rol de moderacion para ping de tickets (nombre/ID).
- Invitar el bot al servidor.
- Aprobar login del MCP de Supabase.
- Reconectar MCP de UptimeRobot (en `error`).
