# Handoff

## Objetivo
Rebalancear el sistema de niveles por mensajes (actividad): umbrales demasiado bajos y roles con color solido en vez de degradado.

## Estado actual
### Hecho
- Umbrales de mensajes subidos de 50/150/500/1000 a 500/2500/10000/25000 en `ActivityService.ts`.
- Roles creados/actualizados con `colors: { primaryColor, secondaryColor }` (degradado Discord) en lugar de `color` solido.
- `runSetup` ahora edita roles existentes para aplicar degradados y sincroniza umbrales viejos en DB (borra registro stale por roleId y upsert con umbral nuevo).
- Dashboard `ActividadPage`: umbral por defecto al crear rol manual pasa de 50 a 500.
- Mocks en `api-client.ts` alineados a nuevos umbrales.
- `memory.md` actualizado con defaults nuevos.
- Typecheck bot: pasa.

### No funciona / sin confirmar
- Produccion sigue con umbrales viejos en DB hasta que se ejecute setup de actividad (`/actividad setup` o boton en dashboard).
- Degradados en roles existentes de Discord solo se aplican al re-ejecutar setup.
- Redeploy Render no hecho.

### Sin probar
- Setup real en Central Dev prod con bot online.
- Que los nuevos umbrales frenen unlocks de Senior/Legend.
- Visual de degradados en Discord client.

## Archivos en vuelo
- `apps/bot/src/modules/activity/ActivityService.ts` — umbrales, gradientes, sync en setup
- `apps/web/src/pages/ActividadPage.tsx` — default umbral 500
- `apps/web/src/lib/api-client.ts` — mocks
- `memory.md` — documentacion de defaults

## Cambios de sesion
- Rebalance actividad: 20x-25x mas mensajes para Senior/Legend; roles en degradado.

## Intentos fallidos
- (ninguno)

## Siguiente paso
Redeploy, ejecutar setup de actividad en Central Dev prod (`POST /api/guilds/:guildId/activity/setup` o `/actividad setup`), verificar que roles tengan degradado y que dejen de spamear anuncios de Senior.
