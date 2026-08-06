# Handoff — Central Dev

## Objetivo

Picker visual al nivel SelfBot (Space Grotesk + friend-picker).

## Estado actual

### Funciona
- Tipografia: `Space Grotesk` (como SelfBot), JetBrains Mono para mono.
- `DiscordPicker` redibujado: trigger label+subtitle+badge+chevron, panel con borde refract y highlight, opciones con meta, grupos `[ Nombre ]`.
- Playwright: font Space Grotesk, gap=6 bajo trigger, dx=0, nav-item restaurado (37px).
- CSS de nav/timeline/ticket-table que se habia borrado al reemplazar el bloque del picker: restaurado.

### Sin publicar
- Cambios locales pendientes de commit/push.

## Archivos en vuelo
- `apps/web/src/components/DiscordPicker.tsx`
- `apps/web/src/styles/primitives.css`, `tokens.css`
- `apps/web/index.html`
- `apps/web/src/pages/AutorolesPage.tsx`
- `memory.md`

## Intentos fallidos
- Reemplazo de CSS del picker se comio `.nav-item`/`.timeline` (entre picker y discord-user); recuperado desde HEAD.

## Siguiente paso
Commit + push; hard-refresh en live.
