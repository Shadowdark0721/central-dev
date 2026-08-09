# Handoff

## Objetivo
Bug de OAuth: al abrir el link publico de un ticket (`/t/<ticketId>`) sin sesion, tras autenticarse con Discord el usuario caia al dashboard en vez de volver al ticket.

## Que se hizo
- Fase 1 (fix "Rol a llamar", previo): helpers `ticketRoleOverwrite`/`ensureTicketRoleOverwrite` en `channelPermissions.ts`; aplicados en `TicketService.open` y `SetupService.applyPermissions`. Commit `f5c1d49`.
- Fase 2 (fix "aplicar permisos", previo): `SetupService.applyPermissions` fetchea openers como miembros antes del loop y aplica por canal en try/catch. Commit `0175a61`.
- Fase 3 (este mensaje, fix redirect OAuth): en `apps/web/src/lib/api-client.ts`, el manejo de 401 redirige a `/login?next=<pathname+search>` (antes `/login` a secas, perdiendo el destino). En `apps/web/src/pages/LoginPage.tsx`, el boton "Iniciar sesion con Discord" enlaza a `/api/auth/discord?next=<next de la query>` (antes sin `next`). El backend ya soportaba `?next=` (`parseNext` + cookie `oauth_state` + redirect en el callback); con esto el flujo completo queda: ticket -> login -> Discord -> callback -> ticket.

## Estado actual
- Working tree: `apps/web/src/lib/api-client.ts` y `apps/web/src/pages/LoginPage.tsx` modificados, mas `handoff.md`/`memory.md`.
- `pnpm --filter @central-dev/web build` OK (tsc + vite).
- Sin lints en los archivos tocados.
- Todavia SIN commit ni push de la fase 3 (git-phase-commits: se hace al llegar el siguiente mensaje).
- Render: corre la fase 2 (`0175a61`).

## No probado
- En vivo en prod: abrir `/t/<ticketId>` sin sesion, loguearse y confirmar que vuelve al ticket.
- Flujo de dashboard protegido (p.ej. `g/:guildId` con sesion vencida): con el fix del 401 ahora tambien redirige a `/login?next=...` y al terminar vuelve a la URL original.

## Archivos en vuelo
- `apps/web/src/lib/api-client.ts`
- `apps/web/src/pages/LoginPage.tsx`
- `memory.md`, `handoff.md`

## Siguiente paso
- Al llegar el proximo mensaje: commit + push de la fase 3 (mensaje corto y con humor, sin emojis) y verificar el deploy en Render (health + redireccion real).
