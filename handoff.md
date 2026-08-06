# Handoff

## Objetivo

Construir `central-dev`, un monorepo TypeScript que controla un servidor de Discord (sistema de tickets + autoroles), con bot discord.js, API Fastify y dashboard React, desplegado en Render con base de datos Supabase. El plan `central_dev_architecture_c4451ff3.plan.md` es la guia.

## Estado actual

### Funciona
- Monorepo completo: `packages/db`, `packages/shared`, `apps/bot`, `apps/api`, `apps/web`.
- Build total en verde (`pnpm -r build`).
- Deploy en Render LIVE: web service `central-dev` en `https://central-dev-jcyi.onrender.com`.
- Dashboard con pickers de canales/roles (`DiscordPicker`), liquid glass, video de fondo.
- **pnpm supply chain hardening**: `minimum-release-age=1440` (24h) + `minimum-release-age-strict=true` en config global (`%LOCALAPPDATA%\pnpm\config\rc`) y en `.npmrc` del repo. Regla global `pnpm-only.mdc` actualizada.

### No funciona
- Bot sin probar contra Discord real (falta invitar el bot, Guild ID, rol de moderacion).
- Login completo del dashboard sin probar de punta a punta.

### Sin probar
- Pickers de canales/roles contra un servidor real con el bot online.
- Login real del dashboard de punta a punta (OAuth + callback + sesion).
- Flujo completo de tickets y autoroles en un servidor real.

## Archivos en vuelo

- Ninguno de feature. Cambio de sesion: `.npmrc`, `AGENTS.md`, `memory.md`, regla global `pnpm-only.mdc` (fuera del repo).

## Cambios de sesion

- Activado `minimum-release-age=1440` y `minimum-release-age-strict=true` en pnpm global.
- Mismas claves en `.npmrc` del monorepo (CI/Render).
- Actualizada regla global `pnpm-only.mdc` y resumen en `AGENTS.md` / `memory.md`.

## Intentos fallidos

- Host `aws-0-us-west-2.pooler.supabase.com` | Resultado: "tenant/user not found" | Por que: el proyecto no esta en el cluster aws-0. Solucion: `aws-1-us-west-2`.

## Siguiente paso

Verificar los pickers en produccion con el bot online en el servidor (invitarlo, setear `DISCORD_GUILD_ID` y `ADMIN_ROLE_IDS` en Render).
