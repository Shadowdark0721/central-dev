# Handoff

## Objetivo
Fase FINAL del plan `bienvenidas_y_boosts`: mensajes de bienvenida/despedida/boost con 3 estilos (TEXT, EMBED, CARD con tarjeta PNG via canvas).

## Que se hizo (fase completa, no commitada)
- Shared: `messageStyle.ts` (DTOs + zod + defaults + placeholders + `resolveEmbedStyle`/`resolveCardStyle`), campos welcome/goodbye/boost en `types.ts`/`validators.ts`, `renderTemplate` ampliado a `{memberCount}` y `{{boost}}`.
- Bot: `CardRenderer` (canvas PNG con avatar/borde/overlay/texto), `MessageStyleBuilder` (arma content/embeds/files), `WelcomeService` (add/remove), `BoostService` (guildMemberUpdate, solo transicion a `premiumSince`), bridge `messages.ts` con `sendPreview` (prefijo `[PRUEBA]`), export `@central-dev/bot/messages`.
- API: `POST /api/guilds/:guildId/messages/preview` (`messagePreview.ts`), rutas welcome/boost ya estaban en config (PUT/GET). Assets para subir imagenes: `services/supabaseStorage.ts` + `routes/assets.ts` (POST /assets, bucket via SUPABASE_ACCESS_TOKEN).
- Web: `BienvenidasPage` (tabs Bienvenida/Despedida) + `BoostPage`, componentes `MessageEventEditor`, `MessageStylePicker`, `EmbedBuilderFields`, `CardStyleEditor`, `MessageTestPanel` (Enviar prueba), `ImageUrlOrUpload`, `VariableToolbar`, `Toggle`. Rutas `bienvenidas`/`boost`, nav en Comunidad.
- Sim: secciones `bienvenida` (CARD), `despedida` (EMBED), `boost` (TEXT + sin reenvio si ya era booster), `preview` (sendPreview ok/error). `pnpm sim -- --filter=bienvenidas` = 13 PASS 0 FAIL.

## Estado actual
- Bot + API + web + shared compilan y buildan.
- Sim completo `all`: 219 PASS 1 FAIL. El FAIL (`boton de link a la transcripcion web`, seccion close) es PREEXISTENTE y ajeno a esta fase (verificado haciendo stash: falla tambien sin mis cambios).
- Sim flow usa `sim-flow.db` con `db:push` ya aplicado (columnas welcome/boost/goodbye OK).
- Sin commit ni push en esta fase (fase anterior ya commiteada/pusheada).

## No probado
- Render de tarjeta con avatar real (en sim cae a placeholder porque el URL mock no descarga).
- Boost en Discord real (premiumSince no simulable en mock).

## Archivos en vuelo
- Todos los de la fase (schemas, bot modules, rutas API, componentes web, sim) listados arriba, sin commitear.

## Siguiente paso
- Commit+push de la fase con mensaje humoristico (regla git-commit-naming) al recibir mensaje del usuario.
- Hard-refresh tras deploy y probar: crear/guardar bienvenidas con estilo CARD, BoostPage, y boton Enviar prueba.