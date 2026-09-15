# Handoff

## Objetivo
Pagina publica de consulta de reputacion tipo scamlog de HiddenDevs (`/r`), cerrada en este bloque junto con la jugada grande del feed. Antes: fase 2 (economia/actividad encendidos + feed de comunidad) y fase 3 (simulador determinista) cerradas.

## Estado actual
### Funciona
- Pagina publica `/r` (landing del scamlog): buscador (ID -> salta al perfil, texto -> filtra), filtro por tipo (estafa/blacklist/vigilancia) y filtro por comunidad. Lista de registros activos con tipo, severidad, comunidad, resumen publico, tags, fecha e ID, cada tarjeta enlaza al perfil `/r/:userId`.
- `GET /api/reputation/log` (publico, rate limit 60/min): `ReputationService.publicLog` con query/kind/guildId/limit/offset, scope = solo guilds con red activa, solo evidencia enlazada, nunca notas internas.
- `PublicReputationEntryDTO` ahora incluye `userId` (el log enlaza al perfil).
- `/r/:userId` (perfil publico) con enlace de vuelta a `/r`.
- Fase 1 completa (reputacion), fase 2 completa (economia/actividad + `CommunityFeedService`), fase 3 completa (sim 268 PASS / 0 FAIL).
- Sim de reputacion: 51 PASS / 0 FAIL, incluyendo 6 checks nuevos del registro publico (lista, filtro por tipo, busqueda por ID, busqueda por texto, filtro por comunidad, comunidades incluidas).
- Sim completo: 278 PASS / 0 FAIL.
- Jugada grande end-to-end: `MinigameEngine.resolveSession` publica al feed cuando `net >= COMMUNITY_FEED_JACKPOT_MIN_NET` (500), con titulo `Jugada grande en <juego>`. El sim verifica directo y end-to-end con coinflip forzado a ganar y wallet recargada.
- Typecheck/build limpio en shared, bot, api y web.

### No funciona
- Nada conocido en codigo.

### Sin probar
- La pagina `/r` contra datos reales en el deploy (solo verificada por build + sim del servicio). En dev se puede ver en `localhost:5173/r?preview=1` aunque el log saldra vacio si no hay registros.

## Archivos en vuelo
- Ningun cambio sin commitear (se commiteo y pusheo al cerrar esta fase).

## Cambios de sesion (pagina publica /r + jugada grande)
- `packages/shared/src/types.ts`: `PublicReputationEntryDTO.userId` requerido; `PublicReputationLogDTO` nuevo.
- `apps/bot/src/modules/reputation/ReputationService.ts`: `publicLog(options)` nuevo; `publicProfile` ahora manda `userId` en cada entrada.
- `apps/api/src/routes/reputation.ts`: `GET /reputation/log` publico con rate limit, antes de la ruta `/:userId` (orden importa).
- `apps/web/src/pages/PublicReputationLogPage.tsx`: nueva pagina.
- `apps/web/src/App.tsx`: ruta `/r` (orden antes de `/r/:userId`).
- `apps/web/src/pages/PublicReputationPage.tsx`: header enlaza a `/r`; error de 400 enlaza a `/r`.
- `packages/shared/src/constants.ts`: `COMMUNITY_FEED_JACKPOT_MIN_NET = 500`.
- `apps/bot/src/modules/economy/MinigameEngine.ts`: llama a `communityFeedService.jackpot` al resolver la sesion.
- `apps/bot/src/modules/community/CommunityFeedService.ts`: `GAME_LABELS` para nombres legibles de juegos en el titulo.
- `apps/bot/scripts/simulateFlow.ts`: checks del registro publico y de la jugada grande; limpia buckets/dedupe del feed antes del test end-to-end y recarga la wallet del opener.

## Intentos fallidos
- `publicLog` leyo `name` del row de Guild: el modelo Guild no tiene columna name (los nombres vienen del cache de Discord); se usa `resolveGuildNames`.
- `evidence: { where: { url: { not: null } } }` en el include hizo que TS inferara `any` en el filtro posterior; se casteo a `RawEntry[]`.
- Check del sim "busca por id" con el ID mock (`u-rep-001`, no snowflake): el filtro de ID exige snowflake; se agrega un registro con snowflake real para probar el camino.
- La jugada grande end-to-end fallo 3 veces: (1) `COMMUNITY_FEED_JACKPOT_MIN_NET` no estaba importado en el sim, (2) el dedupe `jackpot:${userId}` de 120s y el token bucket bloqueaban el segundo aviso tras el directo, (3) el opener arrancaba con 100 monedas y `canAfford` rechazaba la apuesta de 700. Arreglos: import + limpiar buckets/dedupe + grant de 5000 monedas.
- Coinflip usa `Math.random`: en el sim se pisa con `() => 0.1` durante la tirada para que gane siempre (net = bet, pasa el umbral).

## Notas de verificacion
- `pnpm sim` necesita `DOTENV_CONFIG_PATH=C:\Central Dev\.env`.
- No correr el sim completo y filtros en paralelo (locks de SQLite).
- Guild sin `name`: los nombres de comunidades en el log salen del cache de Discord; si el bot no esta en el guild, se muestra el ID.

## Siguiente paso
1. Confirmar en Discord tras el deploy: `/perfil`, subida de nivel con canal de anuncios, logro y mision diaria.
2. Verificar que aparezcan `/economia`, `/coinflip`, `/sorteo`, `/misiones` y `/logros` en el picker de comandos.
3. Probar `/r` en prod creando un registro real desde el dashboard y consultandolo sin login.
4. Pendiente de producto: `/economia` reestructurada en comandos top-level, premio semanal del ranking.
