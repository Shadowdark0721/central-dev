# Handoff

## Objetivo
Ejecutar el plan de sistemas comunitarios de Central Dev: sugerencias, moderacion con warnings y rate limits, reseñas de staff en tickets, bienvenida/despedida, logs de mensajes editados/borrados y sistema de actividad con roles. Probar en el bot de pruebas (Central Dev Tests, perfil BOT_PROFILE=test).

## Estado actual
### Funciona
- Monorepo compila completo: `pnpm -r build` en verde (db, shared, bot, web, api). Sin errores de types.
- DB local SQLite sincronizada con `db push` (schema ampliado con todos los modelos). Prisma client generado.
- Fase 0: `BOT_PROFILE=test` en `apps/bot/src/env.ts` (lee `TEST_DISCORD_TOKEN`/`TEST_DISCORD_CLIENT_ID`/`TEST_DISCORD_GUILD_ID` con `requiredEnv`). `.env.example` con `TEST_DISCORD_GUILD_ID` y `BOT_PROFILE`. Tmp scripts de sesion previa borrados.
- Fase 1 sugerencias: slash `/sugerencia crear|aprobar|rechazar|listar`, botones de voto (toggle atomico con transacciones + P2002 manejado) y aprobar/rechazar (rol SuggestionReviewRole + owner), embed editable con banner, DM al autor, AuditLog. API `suggestions.ts` (list, leaderboard, decide con fallback sin bot que igual audita). SuggestionsPage con tabs Configuracion/Lista.
- Fase 2 moderacion: slash `/mod ban|kick|mute|unmute|warn|warnings|warn-remove|purge`, user-apps `Moderar` (menu de acciones + modal de razon) y `Advertencias`. Roles separados por accion (`canModerateBan/Kick/Mute/Warn`), RateLimiterService en memoria por `guildId:staffId:accion`, auto-acciones warn->mute/ban (umbrales configurables), DM opcional, embed en canal de logs, AuditLog, chequeo de jerarquia de roles. API `moderation.ts` (warnings GET/DELETE). ModeracionPage con config (roles, rate limits, auto umbrales) y lista de warnings.
- Fase 3 reseñas: al cerrar ticket, encuesta DM al opener por cada staff que atendio (claimedById + autores de mensajes con rol staff) con botones 1-5 estrellas y comentario opcional (modal). `TicketReview` con unique(ticketId, staffId), AuditLog REVIEW_SUBMITTED. Fix aplicado: `interaction.update` directo (sin `deferUpdate` previo). API `reviews.ts` (perfiles agregados por staffId: tickets atendidos, promedio, distribucion, reseñas recientes). StaffPage.
- Fase 4 bienvenida/despedida: `renderTemplate` en shared con `{user}`, `{userMention}`, `{server}`, `{memberCount}`. WelcomeService en MemberAdd/MemberRemove. Config en tab Comunidad de ConfigPage.
- Fase 5 logs: MessageLogService en MessageUpdate/Delete/BulkDelete, embeds al canal configurado, persistencia en AuditLog, canales ignorados, ignora bots y el canal de logs. Config en tab Comunidad.
- Fase 6 actividad: ActivityService (buffer en memoria con cache de guilds habilitados TTL 60s, flush cada 60s, job diario a las 00:05, rachas con tolerancia, roles MESSAGES permanentes y STREAK con quita si cae, anuncio en canal + AuditLog). Slash `/actividad ver|setup`; setup crea roles "Nivel Junior/Mid/Senior/Legend" (50/150/500/1000 mensajes) y "Racha 3/7/14/30 dias", los registra y asigna los ya alcanzados. API `activity.ts` (leaderboard, perfil, roles CRUD, setup). ActividadPage con leaderboard, perfil y config de roles.
- Web: nav "Comunidad" (Sugerencias, Moderacion, Staff, Actividad) en DashboardLayout, rutas en App.tsx, tab Comunidad en ConfigPage, mocks de preview actualizados (config con campos nuevos + endpoints nuevos).
- Dev server del web verificado: los 5 modulos nuevos y ConfigPage transforman con 200 en Vite.

### No funciona / sin probar
- NADA probado en Discord aun: falta levantar el bot con perfil test y probar los 6 sistemas en Central Dev Tests.
- browser-use no responde en este entorno (2 intentos, devolvio null): la UI solo se verifico por build y dev server, no visualmente.
- Schema de prod (Supabase/Postgres) NO aplicado aun: va via Management API (nunca `migrate deploy`), pendiente de la fase de despliegue.
- Comandos Discord no desplegados aun (el deploy corre al boot del bot).

## Archivos en vuelo
- Bot nuevos: `modules/suggestions/SuggestionService.ts`, `modules/moderation/{ModerationService,RateLimiterService}.ts`, `modules/reviews/ReviewService.ts`, `modules/welcome/WelcomeService.ts`, `modules/messageLog/MessageLogService.ts`, `modules/activity/ActivityService.ts`, `commands/{suggestions,moderation,activity}.ts`, `activity.ts` y `suggestions.ts` (exports usados por la API).
- API nuevas: `routes/{suggestions,moderation,reviews,activity}.ts`.
- Web nuevas: `pages/{SuggestionsPage,ModeracionPage,StaffPage,ActividadPage}.tsx`.
- Modificados: schemas Prisma (x2), shared (validators/types/defaults/templates/index), `api/routes/guilds.ts`, `bot/src/events/index.ts`, `util/admin.ts`, `services.ts`, `modules/tickets/TicketService.ts`, `boot.ts`, `env.ts`, `commands/index.ts`, `bot/package.json`, `App.tsx`, `DashboardLayout.tsx`, `ConfigPage.tsx`, `api-client.ts`, `.env.example`, `handoff.md`.

## Cambios de sesion
- Implementadas las 7 fases del plan (codigo completo y compilando); faltan pruebas en el bot de pruebas y despliegue.

## Intentos fallidos
- `prisma migrate dev`: drift pre-existente (3 columnas aplicadas sin migracion: `applicationReceivedImageUrl`, `applicationWelcomeImageUrl`, `channelStyle`) exige reset y perdida de datos; se uso `db push` para no perder la DB local. La historia de migraciones sigue sin esas 3 columnas (drift pre-existente documentado).
- `tmux-cli`: no disponible en este entorno Windows; no pudo iniciar sesion.
- `browser-use`: devolvio output vacio en 2 intentos; se valido por build + curl al dev server en su lugar.

## Siguiente paso
Levantar el bot con perfil test: `$env:BOT_PROFILE="test"; pnpm --filter @central-dev/bot dev` y probar los 6 sistemas en Central Dev Tests (crear sugerencia y votar, moderar un usuario, cerrar ticket y completar encuesta, entrar/salir del server, editar/borrar mensaje, mandar mensajes y ver rachas). Despues: schema a prod via Management API y deploy a Render.
