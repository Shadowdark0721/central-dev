# Handoff

## Objetivo
Arreglar auditoria (usuario con perfil, no IDs truncados) y la UI de backups (selectores, cron legible, lista sin formato en mayusculas).

## Que se hizo
- API `GET /audit`: resuelve `actorName`/`actorAvatarUrl` (y target USER) via `guild.members.fetch`; fallback a `TicketMessage`; tickets con label `razon #numero`; sugerencias siguen con title.
- DTO `AuditEntryDTO` ampliado: `actorName`, `actorAvatarUrl`, `targetLabel`, `targetName`, `targetAvatarUrl`.
- `AuditoriaPage`: `DiscordUser` con nombre/avatar reales; targets USER como perfil; tickets/sugerencias con label humano (sin `text-meta` uppercase).
- `BackupsPage`: toggles chip en vez de checkboxes crudos; etiqueta + mensajes en stack; cron como "Todos los dias a las 06:00"; componentes como chips; meta sin `.text-meta` (evita ALL CAPS tipo `0 6 * * *` / `ROLES, CANALES...`).
- CSS `.check-toggle*` + `.card-row` en `primitives.css`.
- Mock audit en `api-client.ts` actualizado. Rebuild `@central-dev/shared`.

## Estado actual
- Typecheck API/shared/web OK tras rebuild de shared.
- Sin commit/push aun (fase en curso).

## No probado
- Auditoria en vivo con bot online (perfiles Discord).
- Backups UI en el browser.

## Archivos en vuelo
- `apps/api/src/routes/audit.ts`
- `packages/shared/src/types.ts` (+ dist)
- `apps/web/src/pages/AuditoriaPage.tsx`
- `apps/web/src/pages/BackupsPage.tsx`
- `apps/web/src/styles/primitives.css`
- `apps/web/src/lib/api-client.ts`

## Siguiente paso
- Recargar dashboard (bot online) y verificar auditoria + backups.
- Commit+push al cerrar o al siguiente mensaje (git-phase-commits).
