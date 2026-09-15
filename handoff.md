# Handoff

## Objetivo
Arreglar el canal de despedidas (no enviaba mensajes) y eliminar el spam de etiquetas del sistema de actividad. Antes: pagina publica `/r` del scamlog, jugada grande al feed, fases 1-3 cerradas.

## Estado actual
### Funciona
- Despedida arreglada: `GuildMemberAdd` y `GuildMemberRemove` compartian la clave de dedupe `guild:user` en `events/index.ts`; un usuario que entraba y salia en la misma ventana de 30s se iba sin despedida (y en servers chicos, casi todas las despedidas caian ahi). Ahora las claves son `join:...` y `leave:...`. El sim lo cubre con "despedida tras join en la misma sesion".
- Anti-spam de actividad: `ActivityService.announce` ya no etiqueta; publica embed con nombre visible (`${member.displayName} desbloqueo el rol X`, `allowedMentions: { parse: [] }`).
- El feed comunitario (nivel, logro, dia perfecto, racha, jugada grande) publica con `mentions: []`, sin etiquetas.
- Roles de tipo STREAK: ya no se retiran cuando se rompe la racha salvo que `longestStreak` del usuario quede por debajo del umbral (`highestEarnedStreakRole`), eliminando el ciclo retirar/reasignar/re-anunciar.
- Pagina publica `/r` + jugada grande al feed (bloque anterior, en prod).
- Sim: completo 279 PASS / 0 FAIL; `bienvenidas` 14/14; `comunidadviva` 15/15 con check nuevo "los avisos del feed no etiquetan a nadie".
- Typecheck/build limpio en bot (los demas no cambiaron en este bloque).

### No funciona
- Nada conocido en codigo.

### Sin probar
- Despedida real en Discord de prod (el fix dedupe no es observable en sim con otros escenarios; el check nuevo cubre exactamente el caso roto).
- Que el rol de racha se conserve tras romper la racha en Discord real.

## Archivos en vuelo
- Ningun cambio sin commitear de este bloque (commiteado y pusheado al cerrar).

## Cambios de sesion (despedida + anti-spam)
- `apps/bot/src/events/index.ts`: claves de dedupe `join:guild:user` / `leave:guild:user`.
- `apps/bot/src/modules/activity/ActivityService.ts`: `announce` reescrito (embed sin pings, nombre del rol desde cache, color SUCCESS, llamado a participar); `highestEarnedStreakRole` nuevo; `checkStreakRoles` consulta `longestStreak` fuera del loop y solo retira el rol si `longestStreak < threshold`.
- `apps/bot/src/modules/community/CommunityFeedService.ts`: `mentions: [userId]` -> `mentions: []` en los 5 avisos.
- `apps/bot/scripts/simulateFlow.ts`: check "despedida tras join en la misma sesion" y check "los avisos del feed no etiquetan a nadie".
- `memory.md`: secciones nuevas "Bienvenidas y despedidas" y regla de no-etiquetado en "Feed comunitario".

## Intentos fallidos
- Primera version del guard de streak roles ponia `highestEarnedStreakRole` dentro del loop (una query por rol); se hoisteo fuera.
- El check de no-etiquetado escrito contra `payload.content` directo fallo porque el mock guarda `{ payload }`; se ajusto a `item.payload?.content`.

## Notas de verificacion
- `pnpm sim` necesita `DOTENV_CONFIG_PATH=C:\Central Dev\.env`.
- La config de prod ya estaba bien (`goodbyeEnabled: true` + canal): el bug era codigo, no config.
- No correr el sim completo y filtros en paralelo (locks de SQLite).

## Siguiente paso
1. Desplegar y verificar en Discord: entrada/salida de un usuario de prueba en el canal de despedidas.
2. Verificar que los roles de racha no se retiren al romper la racha y que no haya pings en el canal de anuncios.
3. Pendiente de producto: `/economia` reestructurada en comandos top-level, premio semanal del ranking, y ciclos de engagement que no dependan de avisos (torneos, cooperativo).
