# Handoff — Central Dev

## Objetivo

Picker estilo Discord anclado al trigger + perfil de usuario en dashboard (topbar/sidebar/tickets/transcripciones).

## Estado actual

### Funciona
- `DiscordPicker` absolute bajo el trigger (sin portal, sin liquid-glass en dropdown). Playwright: dx=0, dropdown debajo del boton.
- Perfil Discord: topbar + panel inferior del sidebar (`DiscordUser`), avatares en tickets/transcripciones/detalle.
- API tickets enriquece `openerName` / `openerAvatarUrl` desde `TicketMessage`.
- `Card` acepta `title` (antes solo `heading`; titulos no se veian).
- Preview mocks con querystring strip + opener fields.
- Typecheck web limpio tras rebuild de `@central-dev/shared`.

### Sin publicar
- Cambios locales listos para commit/push a `main` (Render).

## Archivos en vuelo
- `apps/web/src/components/DiscordPicker.tsx`, `DiscordUser.tsx`, `Card.tsx`, `DashboardLayout.tsx`
- `apps/web/src/pages/{Tickets,Transcripts,TicketDetail,Autoroles}Page.tsx`
- `apps/web/src/styles/primitives.css`, `apps/web/src/lib/{discord,api-client}.ts`
- `apps/api/src/routes/tickets.ts`, `packages/shared/src/types.ts`

## Intentos fallidos
- Portal + liquid-glass: dropdown flotaba mal en prod (`27132a4`).

## Siguiente paso
Commit + push; hard-refresh del dashboard live; revalidar selector en Config.
