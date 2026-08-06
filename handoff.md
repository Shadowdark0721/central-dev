# Handoff — Central Dev

## Objetivo

Arreglar el error "Bad Request" al configurar canales en el dashboard y que solo se notifique a los roles que atienden tickets.

## Estado actual

### Funciona

- Causa raiz del "Bad Request": el frontend mandaba `Content-Type: application/json` en POST sin body (setup, panel/sync) y Fastify v5 rechaza body JSON vacio con 400 (`FST_ERR_CTP_EMPTY_JSON_BODY`). Confirmado en logs de Render.
- Fix en `apps/web/src/lib/api-client.ts`: solo se envia `Content-Type: application/json` cuando hay body.
- Defensa extra en `apps/api/src/server.ts`: parser de `application/json` que tolera body vacio (lo convierte a `{}`).
- Ping de roles al abrir ticket (`TicketService.open`): ahora solo roles de la razon + staff (roles que atienden). Fuera admin y close (solo permisos).
- Hint de "Roles que atienden" en el dashboard aclara que se les notifica.
- Simulacion `simulateFlow` 51/51 PASS, incluido check nuevo "ping solo roles que atienden".
- La DB de produccion (Supabase) ya tiene el schema al dia (StaffRole/CloseRole, reasonId/cycle/ticketCounter/ticketCycle). Verificado via Management API.

### No funciona

- Nada conocido.

### Sin publicar

- Cambios sin commit/push (5 archivos: api-client, server.ts, TicketService, ConfigPage, simulateFlow).

### OJO

- Aparecieron durante la sesion cambios de schema prisma + migracion `20260806215918_postulaciones_staff` (en `migrations/` y `migrations-postgres/`) que NO hizo este agente. Parece otro agente/sesion trabajando en paralelo en "postulaciones staff". No tocar, no commitear.

## Archivos en vuelo

- `apps/web/src/lib/api-client.ts`
- `apps/api/src/server.ts`
- `apps/bot/src/modules/tickets/TicketService.ts`
- `apps/web/src/pages/ConfigPage.tsx`
- `apps/bot/scripts/simulateFlow.ts`
- (de otro agente) `packages/db/prisma/schema.prisma`, `schema.postgres.prisma`, migracion `postulaciones_staff`

## Siguiente paso

Con OK del usuario: commit + push a main de los 5 archivos del fix (sin incluir schema/migracion de postulaciones) para que Render redepliegue.
