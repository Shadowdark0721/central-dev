# Handoff — Central Dev

## Objetivo

Arreglar apertura de tickets rota (`CHANNEL_PARENT_INVALID`), select del panel que se quedaba bugueado al fallar, y permisos de canales (panel solo lectura, transcripciones solo staff, tickets privados al rol configurado). Configurable desde el dashboard.

## Estado actual

### Funciona (codigo local, sin deploy)
- `channelPermissions.ts`: overwrites de panel / transcripciones / tickets + resolve de categoria valida (ID razon -> ID guild -> nombre `TICKETS`) + filtro de roles existentes.
- `TicketService.open`: ya no manda `parent` invalido; limpia IDs stale en DB; reaplica overwrites con `permissionOverwrites.set` tras crear el canal.
- Select del panel: `refreshMessage` va en `finally` (aunque falle el open) para que no quede la opcion clavada.
- `SetupService.run`: aplica permisos siempre (canal nuevo o existente); sincroniza `categoryId` de todas las razones a la categoria real.
- `SetupService.applyPermissions`: repara panel, transcripciones y tickets OPEN/CLAIMED.
- API: `POST /guilds/:guildId/permissions/apply`; al guardar config (canales/roles) intenta aplicar permisos automaticamente.
- Dashboard Configuracion: boton "Aplicar permisos" + hints de que hace cada campo.

### Sin publicar
- Cambios solo locales. No hay commit/push de esta fase aun. Render sigue con el codigo viejo hasta deploy.

## Archivos en vuelo
- `apps/bot/src/modules/tickets/channelPermissions.ts` (nuevo)
- `apps/bot/src/modules/tickets/TicketService.ts`
- `apps/bot/src/modules/setup/SetupService.ts`
- `apps/bot/src/events/index.ts`
- `apps/bot/src/setup.ts`
- `apps/api/src/routes/setup.ts`
- `apps/api/src/routes/guilds.ts`
- `apps/web/src/pages/ConfigPage.tsx`

## Intentos fallidos
- Ninguno en esta fase. Typecheck bot/api/web OK tras rebuild del bot.

## Siguiente paso
1. Commit + push + deploy Render.
2. En dashboard: setear roles staff/admin/cerrar, categoria valida, Guardar o "Aplicar permisos".
3. Si la categoria fue borrada en Discord: "Configurar automaticamente" o elegir categoria viva en el picker.
4. Verificar: abrir ticket, select se resetea, canal privado, `#abrir-ticket` sin escritura, `#transcripciones` solo staff.
