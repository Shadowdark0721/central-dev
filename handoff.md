# Handoff — Central Dev

## Objetivo

Join role visible aunque este deshabilitado + 4 avisos CSS de Edge Tools.

## Estado actual

### Funciona
- Bug: GET/PUT `/autorole` devolvia `roleId: null` si `enabled=false`, asi la UI mostraba "Sin rol" tras guardar pausado. Ahora siempre devuelve el roleId real.
- UI: al elegir rol se auto-habilita; texto de ayuda; entradas de reaction muestran nombre del rol (`RoleLabel`).
- CSS: `-webkit-user-select`, orden de `backdrop-filter`, scrollbar en `@supports`.

### Sin publicar
- Commit/push pendiente.

## Archivos en vuelo
- `apps/api/src/routes/autoroles.ts`
- `apps/web/src/pages/AutorolesPage.tsx`
- `apps/web/src/styles/primitives.css`
- `apps/web/src/lib/api-client.ts`

## Siguiente paso
Commit + push; hard-refresh Autoroles en live.
