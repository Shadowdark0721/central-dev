# Handoff

## Objetivo
Dashboard manda al guild seleccionado; no hardcodear guilds en scripts.

## Estado
- El dashboard YA usaba `guildId` de la URL. El fallo fue sembrar a mano con `DISCORD_GUILD_ID` del `.env` (Tests).
- Mejoras: Razones auto-sincroniza el panel del guild seleccionado al crear/editar/ordenar/borrar; toggle "Marcar como postulacion"; toasts muestran el guildId.
- Central Dev y Tests ya tienen Postulacion a staff en Discord.

## Archivos en vuelo
- `apps/web/src/pages/ConfigPage.tsx`
- `apps/bot/src/modules/tickets/PanelService.ts`

## Intentos fallidos
Ninguno.

## Siguiente paso
Push; usuario usa Config > Razones en el servidor que elija y "Aplicar al Discord de este servidor".
