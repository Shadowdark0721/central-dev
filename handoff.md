# Handoff

## Objetivo
Seguir puliendo el dashboard y los sistemas comunitarios mientras el usuario prueba TODO en el bot de pruebas (Central Dev Tests). NO hacer commit/push/produccion hasta que el usuario lo autorice. Esta sesion: sugerencias v2 (2 canales, apps de usuario, sin DMs), capture style por categorias, canal de logs, y dejarlo corriendo en test.

## Estado actual
### Funciona
- Monorepo compila completo: `pnpm -r build` en verde (exit 0).
- Todo lo anterior live en prod (commit `5902ee5`) + trabajo local sin commit de sesiones previas.
- NUEVO esta sesion (todo local, sin commit): sugerencias v2 + canal de logs + capture style extendido.

### Actividad configurable desde el dashboard (nuevo)
- El usuario reporto que Roles de actividad solo tenia setup y no dejaba configurar nada.
- Ahora en Actividad > Roles de actividad: card "Configuracion de actividad" (toggle activityEnabled, picker canal de anuncios, `activityMinDailyMessages` y `activityStreakTolerance`), card "Agregar rol propio" (DiscordPicker rol + tipo MESSAGES/STREAK + umbral, POST /activity/roles con validacion de duplicado 409), boton "Recalcular rachas" (POST /activity/recalc -> `ActivityService.recalcGuild` por-guild, no global), y el setup de roles por defecto sigue.
- Endpoints nuevos en `apps/api/src/routes/activity.ts`: POST `/activity/roles` (schema `activityRoleCreateSchema`) y POST `/activity/recalc`. Export `runActivityRecalc` en `apps/bot/src/activity.ts`.
- `ActividadPage.tsx` reescrita (RolesTab carga roles + config en paralelo, guarda via PUT /config). Mocks en api-client.

### Actividad: extras (nuevo, followups del usuario)
- Busqueda de perfil: card "Buscar usuario" por ID en el leaderboard; el perfil ahora muestra progreso hacia CADA rol (chips Desbloqueado / Faltan N mensajes|dias) via `ActivityProfileDTO.messagesRoles/streakRoles` (endpoint /activity/:userId los calcula).
- Canales ignorados: `activityIgnoreChannels` (Json) en Guild; `ActivityService.onMessage` los omite (cache de config 60s junto a enabled). Config en dashboard (picker multiple) y validators/migraciones.
- Leaderboard de rachas: GET /activity/streaks (top 25 por currentStreak) + tabs "Por mensajes / Por rachas" en la web. OJO orden de mocks: streaks ANTES del regex de perfil.
- `GuildConfigDTO.activityIgnoreChannels: string[] | null` requerido (mocks actualizados).

### Sugerencias v2 (nuevo)
- Setup (`Configurar sugerencias` en dashboard o `/sugerencia setup`) crea en categoria SUGERENCIAS DOS canales de solo lectura: `sugerir` (embed con boton "Hacer una sugerencia") y `sugerencias` (donde el bot publica cada sugerencia con votos). Guarda `suggestionPanelChannelId` + `suggestionChannelId` + `suggestionPanelMessageId`.
- El modal crea/publica SIEMPRE en el canal de publicaciones (`suggestionChannelId`), aunque se abra desde el canal del boton.
- NO hay botones aprobar/rechazar en el embed (solo votos). Decision solo por: user apps "Aprobar sugerencia" / "Rechazar sugerencia" (menu Apps sobre el autor; cupo user menus 4/5), slash `/sugerencia aprobar|rechazar`, o dashboard. Las apps se sincronizan con `suggestionReviewRoleIds` (solo esos roles + owner; `setDefaultMemberPermissions(0n)`).
- SIN DMs por defecto: `suggestionDmEnabled` (default false) controla los avisos de sugerencia (publicada/decidida/en revision). Toggle en dashboard.
- Revision opcional `suggestionReviewEnabled`: las nuevas entran a cola IN_REVIEW sin publicar; revisor las publica o descarta (user app sobre el autor actua sobre la mas reciente PENDING/IN_REVIEW).
- Captura de estilo extendida: `GuildChannelStyle` ahora incluye `suggestionCategoryName`, `suggestionPanelName`, `suggestionPanelTopic`, `suggestionPanelOverwrites`, `suggestionName`, `suggestionTopic`, `suggestionOverwrites`. El boton "Guardar estilo de canales" captura tickets + sugerencias (opcional, si existen); el setup de sugerencias usa esos nombres/emojis/overwrites.
- Setup de tickets ahora crea canal `logs` (solo staff/admin/close, sin escribir) y lo guarda en `moderationLogChannelId`. "Aplicar permisos" tambien re-aplica overwrites al canal de logs.
- Guard defensivo en `GET /auth/discord` (`apps/api/src/routes/auth.ts`): si `PUBLIC_URL` es placeholder (`TUAPP`/`cambiar`) o en prod no es https, responde 503 en vez de generar URL de OAuth rota (Discord 400 invalid redirect_uri).

## Archivos en vuelo
- Nuevos esta sesion: `packages/db/prisma/migrations/20260807120000_suggestion_v2/migration.sql` (+ postgres), `apps/bot/src/modules/suggestions/SuggestionSetupService.ts` (fase anterior, modificado).
- Modificados esta sesion: `packages/shared/src/{constants,channelStyle,types,validators}.ts`, `packages/db/prisma/{schema,schema.postgres}.prisma`, `apps/bot/src/{services,suggestions}.ts`, `apps/bot/src/commands/{suggestions,index}.ts`, `apps/bot/src/events/index.ts`, `apps/bot/src/commandPermissions.ts`, `apps/bot/src/modules/suggestions/SuggestionService.ts`, `apps/bot/src/modules/setup/SetupService.ts`, `apps/bot/src/modules/tickets/{channelPermissions,channelStyle}.ts`, `apps/api/src/routes/{guilds,suggestions}.ts`, `apps/web/src/pages/{SuggestionsPage,ConfigPage}.tsx`, `apps/web/src/lib/api-client.ts`.
- Pendientes de sesiones previas (sin commit): seguridad/auditoria, AutorolesPage, todo lo del handoff anterior.
- Dev servers de test: API+bot test en 8080 y web en 5173 corriendo; logs en /tmp/api-test.log y /tmp/web-test.log. CUIDADO: los `tsx watch` de la API reinician solos al cambiar `packages/*/dist` y a veces quedan colgados (SyntaxError si el dist se recompilo a medias, o EADDRINUSE por procesos zombie). Si la API no responde: matar los tsx con `powershell -File C:/tmp/kill-api.ps1` (script que mata node de Central Dev con tsx) y re-arrancar con nohup. Los procesos previos se mataron para liberar la DLL de Prisma.

## Comandos de arranque local (recordatorio)
- API dashboard + bot de pruebas: `cmd /c "set BOT_PROFILE=test&& set START_BOT=true&& set DOTENV_CONFIG_PATH=C:\Central Dev\.env&& pnpm --filter @central-dev/api dev"` (desde bash con nohup + `//c`).
- Web: `pnpm --filter @central-dev/web dev`
- IMPORTANTE OAuth: sin `BOT_PROFILE=test` el login local falla. Central Dev Tests (`1534393063961788476`) -> `http://localhost:8080/api/auth/discord/callback`.

## Intentos fallidos
- `prisma generate` con dev servers vivos: EPERM en `query_engine-windows.dll.node`. Los `tsx watch` re-spawnean al hijo al matar solo el proceso hijo: matar PADRES y hijos.
- Context menus de mensaje: cupo 5/5 (postulacion), por eso aprobar/rechazar de sugerencias va por USER apps.
- `isTextBased()` no alcanza para `.send()`: usar `isSendable()`.
- Guard del endpoint `POST /decide` rechazaba IN_REVIEW: admitir ambos estados accionables.
- Un str_replace en events duplico el handler de votos: se corrigio leyendo el archivo y reemplazando el bloque completo.

## Siguiente paso
Probar en Central Dev Tests: Actividad > Roles de actividad (config dias/mensajes/canal, agregar rol propio, recalcular, setup con canal de anuncios, anuncio semanal); Sugerencias (2 canales, apps de usuario, revision, toggle DM); setup de tickets (canal logs); Auditoria (descripciones legibles). Cuando el usuario de el OK: commit + push a main (deploy Render) + aplicar schema a Supabase (Management API: columnas + enum de las migraciones 20260807090000, 20260807120000 y 20260807170000) + reescribir handoff.
