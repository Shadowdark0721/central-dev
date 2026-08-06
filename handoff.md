# Handoff — Central Dev

## Objetivo

Construir `central-dev`, monorepo TypeScript (bot discord.js + API Fastify + dashboard React) para tickets y autoroles en Discord, deploy en Render + Supabase.

## Estado actual

### Funciona
- Monorepo + deploy Render LIVE (`https://central-dev-jcyi.onrender.com`).
- Simulacion bot 50/50 en verde (`apps/bot/scripts/simulateFlow.ts`).
- Build 5 paquetes en verde.
- DiscordPicker: dropdown via `createPortal` a `document.body` (ya no se desancora por liquid-glass), altura ~220px, ancho max 320px.
- Configuracion unida a la nav de Tickets (se quito seccion Ajustes).
- Roles de tickets configurables: admin / atienden (staff) / cierran (close).

### No funciona / sin probar en Discord real
- Flujo completo con bot online en servidor real.
- Login dashboard punta a punta.
- Pickers reales con bot online.
- Migracion `StaffRole`/`CloseRole` en Supabase prod (SQL listo en `migrations-postgres/20260806180000_ticket_role_perms`; falta aplicar via Management API).

## Archivos en vuelo (esta sesion, sin commit todavia)

- `apps/web/src/components/DiscordPicker.tsx` — portal + measure compacto
- `apps/web/src/pages/AutorolesPage.tsx` — ActiveMessageSelect tambien portal
- `apps/web/src/styles/primitives.css` — dropdown mas chico
- `apps/web/src/components/DashboardLayout.tsx` — Config en Tickets
- `apps/web/src/pages/ConfigPage.tsx` — pickers staff/close
- `packages/db/prisma/schema*.prisma` + migraciones `ticket_role_perms`
- `packages/shared` types/validators `staffRoleIds`/`closeRoleIds`
- `apps/api/src/routes/guilds.ts` — sync de las 3 tablas de roles
- `apps/bot/src/util/admin.ts` — `canClaimTicket` / `canCloseTicket`
- `apps/bot/src/events/index.ts`, `TicketService`, `SetupService`

## Intentos fallidos

- `sim-flow.db` viejo sin StaffRole: reset recreando DB + migrate deploy.

## Siguiente paso

1. Commit+push de esta fase (pickers + roles + nav).
2. Aplicar SQL de `StaffRole`/`CloseRole` en Supabase prod.
3. Redeploy Render y probar selectores + roles en servidor real.
