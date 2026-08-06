# Central Dev

Monorepo TypeScript que controla un servidor de Discord: bot con sistema de tickets y autoroles, API REST y dashboard web.

## Stack

- pnpm workspaces + TypeScript estricto (ESM, Node 24)
- `apps/bot` — discord.js v14 (tickets + autoroles)
- `apps/api` — Fastify v5 (REST + OAuth2 de Discord, sirve el dashboard)
- `apps/web` — React 19 + Vite + Tailwind
- `packages/db` — Prisma (SQLite en dev, Supabase/Postgres en produccion)
- `packages/shared` — constantes, DTOs y validadores compartidos

## Requisitos

- Node 24, pnpm 10
- `.env` en la raiz (ver `.env.example`). Los secretos nunca van al repositorio.

## Comandos

```bash
pnpm install
pnpm db:generate
pnpm -r build
pnpm --filter @central-dev/bot dev
pnpm --filter @central-dev/api dev
pnpm --filter @central-dev/web dev
pnpm --filter @central-dev/bot deploy
```

## Flujo

1. `/ticket panel` publica el panel; los usuarios eligen razon y abren un canal `ticket-N`.
2. `/ticket claim | close | reopen` gestionan el estado.
3. `/autorole join` y `/autorole reaction` configuran autoroles.
4. El dashboard (API + web) permite gestionar configuracion, razones, autoroles y transcripciones.
