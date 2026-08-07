# Memory — Central Dev

Decisiones estables. Sin secretos. Se actualiza solo con cambios estables.

## Stack

- Monorepo pnpm: `apps/bot` (discord.js v14.27), `apps/api` (Fastify v5.11), `apps/web` (React 19 + Vite 7 + Tailwind 4), `packages/db` (Prisma 6.19), `packages/shared` (constantes, DTOs, zod, transcript HTML).
- TypeScript estricto, ESM, Node 24.
- Base de datos: Prisma 6 con `prisma.config.ts`. SQLite en dev local, Supabase/Postgres en produccion.
- Discord: discord.js v14. Intents: Guilds, GuildMessages, MessageContent (privilegiado), GuildMembers (privilegiado), GuildMessageReactions. Partial de Message/Channel/Reaction/User.
- Auth dashboard: Discord OAuth2 scopes `identify` + `guilds` + `applications.commands.permissions.update` (sin email). Sesion JWT en cookie httpOnly (jose, 1h). Acceso SOLO al owner: `OWNER_DISCORD_USER_IDS` (`1451323308871254138`) en `requireAuth`/`requireGuildAdmin` y gate en el callback OAuth (el resto es redirigido a `/login?error=denied`). Los permisos ManageGuild/Admin y `ADMIN_ROLE_IDS` quedaron sin efecto como puerta de entrada al panel.
- Logs: pino.

## Convenciones del workspace

- `packages/db` usa `prisma.config.ts` (no clave `prisma` en package.json). El `.env` vive en la raiz y se carga desde la config.
- `.npmrc` con hardening tipo fendo (CLI de midudev aun no publicado): `ignore-scripts=true`, `save-exact=true`, `minimum-release-age=1440`, `minimum-release-age-strict=true`, `block-exotic-subdeps=true`, `trust-policy=no-downgrade`, `engine-strict=true`. Misma config en `%LOCALAPPDATA%\pnpm\config\rc`. `prisma generate` se corre manual con `pnpm db:generate`.
- Supply chain: no instalar versiones con menos de 24h; deps con version exacta; sin scripts de lifecycle; sin exotic subdeps; trust policy no-downgrade.
- Prohibido comentarios en codigo y emojis (regla no-comments-no-emoji). Prohibido npm/yarn, solo pnpm.
- Commits con humor, sin emojis, push a main al llegar el siguiente mensaje (git-phase-commits). Hook pre-commit con gitleaks en `.githooks/` (`core.hooksPath` configurado; el hook no-op si gitleaks no esta instalado).
- Secretos solo en `.env` (gitignore) y env vars de Render.
- `ADMIN_ROLE_IDS` (env) acepta IDs de usuario O de rol: el bot valida contra el ID del miembro y contra sus roles; la API lo valida contra el ID de usuario de la sesion.
- La DB de produccion (Supabase) NO tiene tabla `_prisma_migrations` (se maneja con `db push`/ALTERs, no con `prisma migrate deploy`). Los cambios de schema en prod se aplican via Management API de Supabase (`POST /v1/projects/{ref}/database/query` con `SUPABASE_ACCESS_TOKEN`) o SQL editor. El puerto de base de datos (5432/6543) esta bloqueado desde la red local; solo HTTPS (443) sale.
- `DEFAULT_TICKET_REASONS` (`packages/shared/src/defaults.ts`): 10 razones con emoji sembradas por el auto-setup (excepcion deliberada a la regla no-emoji, pedida por el plan).
- `apps/api` importa `@central-dev/bot/sync`, `/boot` y `/guildResources` via exports del package.json del bot.
- Dashboard: los inputs de IDs de Discord (canales, categorias, roles) se reemplazan por `DiscordPicker` (`apps/web/src/components/DiscordPicker.tsx`) + hook `useGuildResources` (`apps/web/src/lib/useGuildResources.ts`), que cargan `GET /api/guilds/:guildId/resources` (bot: `apps/bot/src/guildResources.ts`). Requiere el bot online en el servidor. El dropdown usa `position: absolute` bajo el trigger (sin portal ni liquid-glass en el panel); el glass rompia el anclaje con fixed/portal.
- Roles de tickets en DB: `AdminRole` (todo), `StaffRole` (atender/reclamar), `CloseRole` (cerrar). API/config: `adminRoleIds`, `staffRoleIds`, `closeRoleIds`. Cerrar ticket: solo admin o CloseRole; el opener NO puede cerrar. Confirmacion ephemeral Si/Cancelar obligatoria. Auditoria: `closedById`/`closedAt` + `AuditLog TICKET_CLOSED`; visible en transcript HTML/TXT, embed de cierre y detalle del dashboard. Nav dashboard: Configuracion vive bajo Tickets (no hay seccion Ajustes).
- Permisos de canales: panel = ver sin escribir; transcripciones = solo admin/staff/close; tickets = @everyone deny + opener + roles configurados. Helper `apps/bot/src/modules/tickets/channelPermissions.ts`. Setup y `POST /api/guilds/:guildId/permissions/apply` (y guardar config) reaplica overwrites; categorias invalidas se resuelven o se limpian para evitar `CHANNEL_PARENT_INVALID`.
- Panel Discord: `POST /api/guilds/:guildId/panel/sync` edita el mensaje; `POST .../panel/republish` manda uno nuevo (borra solo el mensaje viejo del panel, no canales/categorias). Dashboard Config: "Actualizar panel" / "Republicar mensaje"; tab Razones: "Actualizar panel en Discord".
- Postulaciones a staff: `TicketReason.isApplication` al abrir ticket crea `Application` PENDING, manda `STAFF_MODERATOR_APPLICATION_FORM` (texto) mencionando al opener; sin modal. Slash `/postulacion aprobar|rechazar|cancelar-decision|recibida|convertir` y Apps `Aprobar postulacion` / `Rechazar postulacion` / `Cancelar decision` / `Postulacion recibida` / `Convertir a postulacion` por canal (`decideByChannel` / `undoDecisionByChannel` / `acknowledgeByChannel` / `convertByChannel`). Cancelar decision vuelve ACCEPTED/REJECTED a PENDING (limpia decided*; si ya se anuncio intenta quitar el rol). Permisos Discord: SOLO `applicationReviewRoleIds` / `applicationAnnounceRoleIds` del dashboard + `OWNER_DISCORD_USER_IDS`; NO basta ManageGuild/AdminRole. Comandos con `defaultMemberPermissions(0)`; al guardar roles de postulacion el dashboard sincroniza overrides de Discord (requiere re-login OAuth). Aprobar/rechazar solo cambian status (sin aviso). Aviso al usuario: `recibida` inmediato; al `/postulacion anunciar` aceptados (canal publico con menciones + ticket/DM) y rechazados (solo ticket/DM). Claim atomico `announced`/`notified` evita DMs duplicados; fallo de `roles.add` no bloquea el aviso (el rol del bot debe estar encima de `applicationRoleId`). `/postulacion terminar` solo rechazos pendientes. Imagenes Pinterest por defecto (`resolveApplicationImageUrls`). Repo legacy: `ShadowDark696/Postulation-Bot`.
- Miembros de ticket: `/ticket add|remove` y context menus User `Añadir al ticket` / `Quitar del ticket` (Apps sobre usuario; sin variante Message para dejar cupo a postulacion). Opener o staff/admin. `deployCommands` corre al boot del bot contra **todos** los guilds en cache + `DISCORD_GUILD_ID` + `DISCORD_GUILD_IDS` (coma-separados); limpia comandos globales para no dejar schemas viejos. Discord limita a 5 message context menus.
- `apps/api` sirve el dashboard compilado (`apps/web/dist`) con @fastify/static; en dev, Vite corre en 5173 y proxya `/api` a 8080.
- Fastify v5: `logger` SOLO acepta config object, no una instancia de pino (error FST_ERR_LOG_INVALID_LOGGER_CONFIG). Usar `logger: { name: "..." }`.

## IDs de servicios (sin secretos)

- Repo: `github.com/ShadowDark696/central-dev` (privado).
- Discord App ID / Client ID: `1534781480939688138`.
- Guild prod **Central Dev**: `1485419548571336737` (panel `➺・🎫ticket`).
- Guild tests **Central Dev Tests**: `1534393063961788476` (panel `abrir-ticket`). El `.env` local `DISCORD_GUILD_ID` suele apuntar al de tests; no confundir al sembrar datos.
- Supabase Project Ref: `lljiyafofhjqlwkssbdt`.
- URL Supabase: `https://lljiyafofhjqlwkssbdt.supabase.co`.
- Render service (PROD): `srv-d9qj8a142hec73eeg64g`, URL `https://central-dev-sljc.onrender.com`, cuenta `` (workspace `tea-d9q0ufugekts73c99m40`, "Central's workspace"). Creado via `RENDER_API_KEY` del `.env`. Repo clonado gracias a que la cuenta GitHub `centraldevresurfaced` es colaborador (push) de `ShadowDark696/central-dev`.
- Render service legacy (suspendido, pendiente de borrado): `srv-d9q2jmrm8hqs73drjqsg`, URL `central-dev-jcyi.onrender.com` (devuelve 503 "Service Suspended"), cuenta `` (workspace `tea-d60rpdkhg0os73f79740`). Misma cuenta aloja `Postulation-Bot` (suspendido) y `Blobi` (Nea-Bot).
- Supabase pooler correcto: `aws-1-us-west-2.pooler.supabase.com:6543` (el `aws-0` da "tenant/user not found"). Usar `?pgbouncer=true&connection_limit=1` para Prisma. La conexion directa `db.<ref>.supabase.co` es IPv6-only y no resuelve desde Render.
- Tipografia dashboard alineada a SelfBot: `Space Grotesk` (+ JetBrains Mono). Pickers copian el patron `friend-picker` (label+subtitle+badge+chevron, panel con borde refract, opciones con meta).
- Dashboard estilo "liquid glass": motor en `apps/web/src/lib/liquidGlass.ts` (filtro SVG feDisplacementMap + aberracion cromatica, receta de la regla liquid-glass), fondo animado en `LiquidBackground.tsx`. Fallback a blur simple en navegadores sin soporte SVG.

## Env

- `.env` local tiene tanto `DISCORD_*` (bot principal) como `TEST_DISCORD_*` (bot de pruebas). El codigo lee `DISCORD_*`; `TEST_*` queda documentado en `.env.example` para un bot de tests.
- `START_BOT=true` en el proceso unificado (bot + API en Render); `apps/bot/src/index.ts` corre el bot standalone.

## Reglas globales de Cursor

Viven en `C:\Users\Usuario\.cursor\rules\*.mdc`. `AGENTS.md` en la raiz del repo apunta a ellas y las resume. Leer al iniciar cada sesion junto con `handoff.md`.

## Sistemas comunitarios (decisiones estables)

- Perfil de pruebas: `BOT_PROFILE=test` en `apps/bot/src/env.ts` lee `TEST_DISCORD_TOKEN`, `TEST_DISCORD_CLIENT_ID`, `TEST_DISCORD_GUILD_ID` (requerida). Correr con `$env:BOT_PROFILE="test"; pnpm --filter @central-dev/bot dev` y probar en Central Dev Tests (`1534393063961788476`). Misma DB SQLite local, todo separado por guildId.
- Modelos nuevos (ambos schemas): `Suggestion`/`SuggestionVote`/`SuggestionReviewRole`, `Warn`/`BanRole`/`KickRole`/`MuteRole`/`WarnRole`, `TicketReview`, `ActivityRole`/`MemberActivityDay`/`MemberStats`. Campos de `Guild`: sugerencias, moderacion, reseñas, bienvenida/despedida, logs de mensajes y actividad.
- Moderacion: roles SEPARADOS por accion (`BanRole`/`KickRole`/`MuteRole`/`WarnRole`); cada accion exige su rol (owner siempre pasa). RateLimiter en memoria por `guildId:staffId:accion` (defaults ban 2/min, kick 3/min, mute 3/min, warn 5/min). No se modera owner ni bots; chequeo de jerarquia de roles.
- Sugerencias: message-apps estan llenas (5/5 postulaciones), por eso aprobar/rechazar va por slash + botones en el embed. Votos con toggle atomico (transacciones). `suggestionChannelId` restringe donde se crea.
- Reseñas: encuesta por DM al opener al cerrar ticket (por cada staff que atendio), mejor esfuerzo sin bloquear el cierre; `TicketReview` unique(ticketId, staffId).
- Bienvenida: `welcomeMessage` se REUTILIZA entre el embed del ticket y la bienvenida del servidor (decision del plan; el campo es compartido, advertido en la UI). Despedida con `goodbyeMessage` propio. Placeholders `{user}`, `{userMention}`, `{server}`, `{memberCount}` (helper `renderTemplate` en shared).
- Actividad: buffer en memoria con flush a DB cada 60s; job diario a las 00:05 recalcula rachas (tolerancia configurable, default 1 dia). Roles MESSAGES permanentes; roles STREAK se asignan al superar el umbral y se quitan si la racha cae. `/actividad setup` crea roles por defecto SIN emojis (regla no-emoji; solo colores): Nivel Junior/Mid/Senior/Legend (50/150/500/1000 mensajes) y Racha 3/7/14/30 dias.
- La DB local SQLite se mantiene con `db push` (drift pre-existente: 3 columnas sin migracion); la historia de `prisma/migrations` no incluye `applicationReceivedImageUrl`, `applicationWelcomeImageUrl` ni `channelStyle`. En prod sigue la politica de Management API/SQL.

## Pendientes del usuario

- Guild ID del servidor de Discord y rol de moderacion para ping de tickets.
- Invitar el bot al servidor (permisos minimos).
- Setear `PUBLIC_URL` real en `.env` (hoy placeholder; en Render ya apunta a `https://central-dev-jcyi.onrender.com`).
- Monitor keep-alive de UptimeRobot para el servicio de Render.
- Los pickers de canales/roles fallan con 503 si el bot no esta online en el servidor; se muestra aviso en el dropdown.
