# Handoff

## Objetivo

Mejora integral de Central Dev (plan `central_dev_mejora_extrema_882d7551.plan.md`): auto-setup del bot, transcripciones con adjuntos/avatares en HTML y TXT, autoroles publicables desde el dashboard y rediseno de la UI. Ya ejecutado en su totalidad hasta donde era posible sin Discord real.

## Estado actual

### Funciona
- Build total en verde (`pnpm -r build`). Smoke test local: API levanta y `/api/health` responde 200.
- Deploy LIVE en Render (commit `285b4e3`): ruta `/api/guilds/:id/setup` responde 401 (existe, pide sesion), HTML del dashboard ya trae tipografia Sora, health 200.
- Migracion de prod aplicada via Management API de Supabase (ALTERs aditivos con IF NOT EXISTS en `TicketMessage` y `ReactionRoleMessage`).
- Auto-setup: `SetupService` (idempotente, case-insensitive) crea categoria TICKETS + `#abrir-ticket` + `#transcripciones`, siembra 10 razones por defecto con emoji y publica el panel. Comando `/setup`, ruta `POST /setup`, botones en HomePage y ConfigPage.
- Transcripciones: `TicketMessage` guarda `authorName`, `authorAvatarUrl`, `attachmentUrls` (Json); se publican `.html` y `.txt` en el canal de transcripciones; `GET /transcripts/:id?format=txt`; botones HTML/TXT en TranscriptsPage y TicketDetailPage (avatares y adjuntos renderizados).
- Autoroles: `ReactionRoleService.publish/update` crean/editan el mensaje real en Discord; rutas `POST /reaction-messages/publish` y `PUT /reaction-messages/:messageId`; `AutorolesPage` con formulario visual (canal, titulo, color, entradas emoji->rol), edicion, toggle activo y rol de bienvenida.
- Dashboard: sidebar con secciones Modulos/Ajustes y acceso directo a Autoroles; HomePage con estado del bot (via `useGuildResources` cacheado), panel, autoroles y boton de setup; tipografia Inter + Sora + IBM Plex Mono; razones con reorden (arriba/abajo).

### No funciona
- Flujos reales de Discord sin probar (bot contra servidor real): `/setup` en vivo, abrir/cerrar ticket con transcripcion, reacciones asignando roles, login de punta a punta.
- El comando `/setup` no esta registrado en Discord: falta correr `pnpm bot:deploy` (necesita bot invitado y online).
- `RENDER_API_KEY` del `.env` es de otro workspace/account: `GET /v1/services` devuelve `[]` y el service ID `srv-d9q2jmrm8hqs73drjqsg` da 404. No se pudo monitorear deploys por API; se sondeo por HTTP.

### Sin probar
- Transcripciones con adjuntos reales en produccion (depende de un ticket real).
- Reaction roles creando mensaje desde el dashboard en un servidor real.

## Archivos en vuelo

- Ninguno de feature pendiente. Nuevos: `apps/bot/src/modules/setup/SetupService.ts`, `apps/bot/src/commands/setup.ts`, `apps/bot/src/setup.ts`, `apps/bot/src/autoroles.ts`, `apps/api/src/routes/setup.ts`, `apps/web/src/pages/AutorolesPage.tsx`, `packages/shared/src/defaults.ts`, migraciones `transcript_attachments` (sqlite y postgres).

## Cambios de sesion

- Esquema: `TicketMessage` + `authorName/authorAvatarUrl/attachmentUrls(Json)`, `ReactionRoleMessage` + `embedColor`. Migracion sqlite aplicada local; migracion postgres escrita a mano y columnas aplicadas a prod via Supabase Management API.
- Emojis en `DEFAULT_TICKET_REASONS`: excepcion deliberada al no-comments-no-emoji porque el plan lo pedia explicitamente ("cada una con emoji") y el campo ya existia; se renderizan en el select menu del panel (`parseEmoji` + `setEmoji`).
- `ConfigPage` perdio la pestana Autoroles (moved to `AutorolesPage` propia con acceso en la sidebar): desvio menor del plan, cumple el espiritu.

## Intentos fallidos

- `prisma migrate dev` en sqlite | "database is locked" | El primer intento timeout dejo huerfanos vivos (`prisma migrate dev` retenian dev.db). Solucion: matar PIDs huerfanos y reintentar.
- Conectar al pooler de Supabase desde esta red | P1001 en puertos 5432/6543 | Puerto de base de datos bloqueado por la red local; la Management API de Supabase (HTTPS) funciona.
- `prisma migrate status` postgres local | P1013 "invalid port" | El password tiene caracteres especiales; construido con `encodeURIComponent` y listo.
- `RENDER_API_KEY` para monitorear deploys | 404 "not found: service" / `[]` en services | La key es de otra cuenta; se sondeo por HTTP.

## Siguiente paso

Invitar el bot al servidor de Discord, correr `pnpm bot:deploy` para registrar `/setup` y ejecutar el checklist de produccion del plan (setup real, ticket con transcripcion .html/.txt con adjuntos, reaction role real, login del dashboard).
