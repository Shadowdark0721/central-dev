# Handoff

## Objetivo

Construir `central-dev`, un monorepo TypeScript que controla un servidor de Discord (sistema de tickets + autoroles), con bot discord.js, API Fastify y dashboard React, desplegado en Render con base de datos Supabase.

## Estado actual

### Funciona
- Monorepo completo + deploy Render LIVE (`https://central-dev-jcyi.onrender.com`).
- Dashboard con pickers, liquid glass, video de fondo.
- Hardening pnpm tipo fendo (CLI no publicado): `.npmrc` + config global con ignore-scripts, save-exact, minimum-release-age 24h, strict, block-exotic-subdeps, trust-policy no-downgrade, engine-strict.
- Extension Better SVG (`midudev.better-svg` v0.5.1) instalada en Cursor y VS Code.

### No funciona
- Bot sin probar contra Discord real.
- Login dashboard sin probar de punta a punta.
- CLI `fendo` / `@midudev/fendo`: 404 en npm y GitHub (no instalable aun).

### Sin probar
- Pickers con bot online en servidor real.
- Flujo completo tickets/autoroles.

## Archivos en vuelo

- `.npmrc`, `AGENTS.md`, `memory.md`, regla global `pnpm-only.mdc` (fuera del repo).

## Cambios de sesion

- Intentado instalar `fendo` via `pnpm dlx`: 404. Aplicado el mismo `.npmrc` que usa midudev en autoskills + extras (`minimum-release-age-strict`).
- Instalada extension Better SVG en Cursor y VS Code.

## Intentos fallidos

- `pnpm dlx fendo` / `@midudev/fendo` | 404 Not Found | El paquete no esta en el registry ni el repo publico.

## Siguiente paso

Cuando midudev publique fendo, instalarlo y dejar que gestione el hardening. Mientras tanto verificar pickers en produccion con el bot online.
