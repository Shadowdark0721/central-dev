# Handoff — Central Dev

## Objetivo

Construir `central-dev`, un monorepo TypeScript que controla un servidor de Discord (sistema de tickets + autoroles), con bot discord.js, API Fastify y dashboard React, desplegado en Render con base de datos Supabase.

## Estado actual

### Funciona
- Monorepo completo + deploy Render LIVE (`https://central-dev-jcyi.onrender.com`).
- Dashboard con pickers, liquid glass, tipografia Inter/Sora. El usuario esta trabajando en el dashboard en paralelo (commits `c08a179`, `6f8fc98` ya en main).
- Comandos slash (`/setup`, `/ticket`, `/autorole`) registrados en el servidor de pruebas `Central Dev Tests` (`1534393063961788476`). `pnpm bot:deploy` arreglado (chocaba con `pnpm deploy`).
- **Simulacion de punta a punta del bot**: `apps/bot/scripts/simulateFlow.ts` con mock de Discord + sqlite local (`file:./sim-flow.db`). 39 checks en verde: setup idempotente, abrir/reclamar/cerrar/reabrir ticket, transcripciones html+txt con avatares y adjuntos, reaction roles, join role y audit logs. Correr con: `cd apps/bot && pnpm exec tsx scripts/simulateFlow.ts` (con `DISCORD_TOKEN` del `.env` raiz, y `prisma db push` previo si se borra la DB).
- Botones de control en tickets: Cerrar (opener o admin), Reclamar (admin), Reabrir (admin). Se quito el `$transaction` interactivo de `TicketService.open` (posible causa del error en prod con el pooler).
- El bot inyecta `TranscriptService` en `TicketService` (antes no se inyectaba: las transcripciones nunca se publicaban).
- Los errores de interacciones se muestran en Discord (mensaje efimero) en vez de "Error en esta interacción".

### Bug real de produccion arreglado (cazado por la simulacion)
- `ReactionRoleService.apply()` buscaba la entrada por `messageId: message.id` (ID de Discord) pero `publish()` guarda las entradas con `messageId: row.id` (ID de fila en DB). Los reaction roles NUNCA asignaban roles. Fix: lookup por relacion `{ message: { messageId: message.id } }`.

### No funciona
- Bot sin probar contra Discord real en flujo completo (falta ejecutar `/setup` de verdad y probar tickets/transcripciones/reaction roles en el servidor).
- Login dashboard sin probar de punta a punta.
- No pude leer logs de Render por API: la `RENDER_API_KEY` del `.env` es de otra cuenta. El usuario ve los logs en el dashboard de Render.

### Sin probar
- Pickers con bot online en servidor real.
- Flujo completo tickets/autoroles en servidor real tras el fix de reaction roles.

## Archivos en vuelo

- `apps/bot/scripts/simulateFlow.ts` (harness de simulacion, nuevo).
- Cambios de sesion: `ReactionRoleService.ts`, `TicketService.ts`, `TranscriptService.ts`, `events/index.ts`, `services.ts` (commiteados en `0e795f1`).

## Cambios de sesion

- Simulacion 39/39 en verde tras arreglar bugs del mock (orden descendente de mensajes, roles cache con `.some`, guild en members).
- Fix reaction roles (bug real de produccion), botones de ticket, inyeccion de TranscriptService, errores visibles en Discord.

## Intentos fallidos

- `prisma generate` con EPERM por DLL bloqueado (proceso node viejo). Retry funciono; el cliente ya tenia los campos nuevos.
- Pooler de Supabase no alcanzable desde esta red (puertos 5432/6543 bloqueados). Cambios de schema a prod se aplican via Supabase Management API (HTTPS 443).

## Siguiente paso

- Esperar redeploy de Render (push `0e795f1`) y probar en el servidor real: `/setup`, abrir ticket con panel, cerrar y ver transcripciones html/txt en `#transcripciones`, reaccionar a un reaction role y verificar que el rol se asigna (esto estaba roto y ahora esta arreglado).
- El usuario sigue con el dashboard en paralelo.
