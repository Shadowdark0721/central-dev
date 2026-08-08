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
- Postulaciones a staff: `TicketReason.isApplication` al abrir ticket crea `Application` PENDING, manda `STAFF_MODERATOR_APPLICATION_FORM` (texto) mencionando al opener; sin modal. Slash `/postulacion aprobar|rechazar|cancelar-decision|recibida|convertir` y Apps Message `Aprobar postulacion` / `Rechazar postulacion` / `Postulacion recibida` por canal (`decideByChannel` / `acknowledgeByChannel`). `Cancelar decision` y `Convertir a postulacion` solo por slash (cupo Discord de 5 message-apps compartido con sugerencias). Cancelar decision vuelve ACCEPTED/REJECTED a PENDING (limpia decided*; si ya se anuncio intenta quitar el rol). Permisos Discord: SOLO `applicationReviewRoleIds` / `applicationAnnounceRoleIds` del dashboard + `OWNER_DISCORD_USER_IDS`; NO basta ManageGuild/AdminRole. Comandos con `defaultMemberPermissions(0)`; al guardar roles de postulacion el dashboard sincroniza overrides de Discord (requiere re-login OAuth). Aprobar/rechazar solo cambian status (sin aviso). Aviso al usuario: `recibida` inmediato; al `/postulacion anunciar` aceptados (canal publico con menciones + ticket/DM) y rechazados (solo ticket/DM). Claim atomico `announced`/`notified` evita DMs duplicados; fallo de `roles.add` no bloquea el aviso (el rol del bot debe estar encima de `applicationRoleId`). `/postulacion terminar` solo rechazos pendientes. Imagenes Pinterest por defecto (`resolveApplicationImageUrls`). Repo legacy: `ShadowDark696/Postulation-Bot`.
- Miembros de ticket: `/ticket add|remove` y context menus User `Añadir al ticket` / `Quitar del ticket` (Apps sobre usuario). Opener o staff/admin. `deployCommands` corre al boot del bot contra **todos** los guilds en cache + `DISCORD_GUILD_ID` + `DISCORD_GUILD_IDS` (coma-separados); limpia comandos globales para no dejar schemas viejos. Discord permite hasta **15** message context menus y **15** user context menus por app (subio de 5). Hoy usamos 3 postulacion + 2 sugerencia Message. No hay visibilidad situacional automatica por canal; lo mas cercano son permission overrides tipo Channel (ocultar si no tienes permiso).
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

- `.env` local tiene tanto `DISCORD_*` (app Central Dev, PRODUCCION) como `TEST_DISCORD_*` (app Central Dev Tests, PRUEBAS). Con `BOT_PROFILE=test`, `apps/bot/src/env.ts` y `apps/api/src/env.ts` leen `TEST_DISCORD_*` (token del bot + OAuth del panel); sin el perfil leen `DISCORD_*`. Son DOS apps de Discord distintas y NO se mezclan.
- `START_BOT=true` en el proceso unificado (bot + API en Render); `apps/bot/src/index.ts` corre el bot standalone.

## Reglas globales de Cursor

Viven en `C:\Users\Usuario\.cursor\rules\*.mdc`. `AGENTS.md` en la raiz del repo apunta a ellas y las resume. Leer al iniciar cada sesion junto con `handoff.md`.

## Sistemas comunitarios (decisiones estables)

- Perfil de pruebas: `BOT_PROFILE=test` en `apps/bot/src/env.ts` y `apps/api/src/env.ts` hace que TODO use la app Central Dev Tests (`TEST_DISCORD_*`). Para que el dashboard local filtre el server del bot de pruebas y lo muestre online, la API debe arrancarse con `START_BOT=true` (el bot corre DENTRO del proceso de la API, igual que Render; `getBotGuilds` en `apps/bot/src/clientStore.ts` necesita el client de ese proceso). Comando: `cmd /c "set BOT_PROFILE=test&& set START_BOT=true&& set DOTENV_CONFIG_PATH=C:\Central Dev\.env&& pnpm --filter @central-dev/api dev"`. NO correr ademas el bot standalone con el mismo token (Discord desconecta al primero). Probar en Central Dev Tests (`1534393063961788476`). Misma DB SQLite local, todo separado por guildId.
- OAuth del dashboard local usa la app Central Dev Tests: `apps/api/src/env.ts` respeta `BOT_PROFILE=test` y elige `TEST_DISCORD_CLIENT_ID`/`TEST_DISCORD_CLIENT_SECRET`; sin el perfil usa `DISCORD_*` (Central Dev, produccion). Arrancar la API local con `BOT_PROFILE=test` (junto a `START_BOT=false`). Redirects registrados en el portal: Central Dev (`1534781480939688138`) tiene `https://central-dev-sljc.onrender.com/api/auth/discord/callback` (prod); Central Dev Tests (`1534792803966648320`) tiene `http://localhost:8080/api/auth/discord/callback` (local). El bot de pruebas usa sus propias credenciales `TEST_DISCORD_*` solo para Discord, no para el OAuth del panel.
- Modelos nuevos (ambos schemas): `Suggestion`/`SuggestionVote`/`SuggestionReviewRole`, `Warn`/`BanRole`/`KickRole`/`MuteRole`/`WarnRole`, `TicketReview`, `ActivityRole`/`MemberActivityDay`/`MemberStats`. Campos de `Guild`: sugerencias, moderacion, reseñas, bienvenida/despedida, logs de mensajes y actividad.
- Moderacion: roles SEPARADOS por accion (`BanRole`/`KickRole`/`MuteRole`/`WarnRole`); cada accion exige su rol (owner siempre pasa). RateLimiter en memoria por `guildId:staffId:accion` (defaults ban 2/min, kick 3/min, mute 3/min, warn 5/min). No se modera owner ni bots; chequeo de jerarquia de roles.
- Sugerencias: Apps de mensaje `Aprobar sugerencia` / `Rechazar sugerencia` (type Message, cupo Discord 5/5 compartido con postulaciones). Postulaciones dejaron solo 3 message-apps (`Aprobar`/`Rechazar`/`Postulacion recibida`); `Cancelar decision` y `Convertir a postulacion` quedan solo en slash `/postulacion`. `decideByMessage` resuelve por `messageId` o `reviewMessageId`. Tambien slash + botones en el embed. Votos con toggle atomico (transacciones). `suggestionChannelId` restringe donde se crea. Setup (`POST /suggestions/setup` o `/sugerencia setup`): categoria `SUGERENCIAS` + canal `sugerencias` de solo lectura (ve + vota por botones, sin escribir) con embed de boton `Hacer una sugerencia` (`sugerencia-open` abre el modal). `suggestionReviewEnabled` (dashboard, default false): activado, las nuevas entran en cola `IN_REVIEW` (sin publicar, DM al autor) y un revisor las publica (PENDING) o descarta; slash sin id prioriza la IN_REVIEW mas antigua. `suggestionPanelMessageId` guarda el embed del setup.
- Reseñas: encuesta por DM al opener al cerrar ticket (por cada staff que atendio), mejor esfuerzo sin bloquear el cierre; `TicketReview` unique(ticketId, staffId).
- Bienvenida: `welcomeMessage` es SOLO del ticket; la bienvenida del servidor usa `welcomeServerMessage` (separado en sesion posterior al plan). Despedida con `goodbyeMessage` propio. Placeholders `{user}`, `{userMention}`, `{server}`, `{memberCount}` (helper `renderTemplate` en shared).
- Autoroles: `GuildJoinRole` tiene `applyToBots` (default false) y `botRoleId` (rol para bots que se unen). `POST /api/guilds/:guildId/autorole/apply-all` aplica a todos los miembros actuales (asignado/bots/failed en el resultado; el bot debe tener el rol por encima y ManageRoles). Los roles managed no se asignan.
- Actividad: buffer en memoria con flush a DB cada 60s; job diario a las 00:05 recalcula rachas (tolerancia configurable, default 1 dia). Roles MESSAGES permanentes; roles STREAK se asignan al superar el umbral y se quitan si la racha cae. `/actividad setup` crea roles por defecto SIN emojis (regla no-emoji; solo colores): Nivel Junior/Mid/Senior/Legend (50/150/500/1000 mensajes) y Racha 3/7/14/30 dias.
- La DB local SQLite se mantiene con `db push` (drift pre-existente: 3 columnas sin migracion); la historia de `prisma/migrations` no incluye `applicationReceivedImageUrl`, `applicationWelcomeImageUrl` ni `channelStyle`. En prod sigue la politica de Management API/SQL.

## Economia (Fases 1-2 del plan ECONOMIA.md)

- Ledger inmutable: todo movimiento pasa por `EconomyService` (apps/bot/src/modules/economy/EconomyService.ts) dentro de un `$transaction`; siempre escribe `EconomyTransaction` con `balanceAfter` del saldo tras el cambio. Debit/spend/transfer usan `updateMany` condicional (`WHERE balance >= amount`) para evitar carreras; nunca lectura->escritura sin guard.
- Config con cache de 60s (`getConfig` hace upsert del Guild si falta); `setConfig` invalida. Defaults en schema + `ECONOMY_DEFAULTS` en shared.
- Daily (`DailyService`) y Work (`WorkService`) usan guard atomico `updateMany` sobre `lastDailyAt`/`lastWorkAt` (rechaza doble claim); si el credit falla, revierten el timestamp.
- Transfer aplica `transferTaxPercent` (2%): el sender paga amount+tax, el receiver recibe amount, ledger `TRANSFER_OUT/IN` + `TAX` con userId null. Receiver cap al maxWallet.
- Shop (`ShopService`): items ROLE asignan rol por Discord (requiere bot con ManageRoles y rol por encima; si falla, refund), LUCKY_BOX se abre al comprar (no queda en inventario), maxOwned/stock validados, boosters en memoria (Map guild:user, v1). ROLE y LUCKY_BOX solo qty 1.
- Seeds (shared `defaults.ts`): `defaultGamesConfig` (10 juegos con `GAME_DEFAULT_EDGE`), `defaultJobs`, `defaultBusinesses`, `defaultFishCatalog`, `defaultItems`, `defaultTriviaPack`. `/economia setup` (admin) siembra todo idempotente (items/trivia por nombre, resto por unique); game configs y jobs se auto-siembran en primer acceso.
- Comandos: `/economia balance|pay|daily|work|jobs|leaderboard|stats|shop|inventory|buy|sell|use|setup`. Todos ephemeral; manejo de `EconomyError`.
- Sin emojis en seeds de economia (regla no-emoji). `RARITY_COLORS` en shared para UI.

### Minijuegos (Fases 3-4)

- `MinigameEngine` (apps/bot/src/modules/economy/MinigameEngine.ts): sesiones en `GameSession` (ACTIVE/FINISHED/TIMEOUT, TTL 15 min), wager con `spend` y guard `updateMany WHERE status=ACTIVE` en resolve (sin doble payout ni doble click), customId compacto `minigame:<sessionId>:<action>:<data?>:<nonce>` (nonce rompe cache de Discord), timers de animacion por sesion limpios en resolve, y job de cleanup cada 60s que hace TIMEOUT + REFUND. Los juegos registran un handler `start/handleButton/onTimeout` (~100 lineas para un juego nuevo). Los ticks leen `ctx.session.state` en memoria (snapshot del contexto); si un boton muta el estado via un contexto nuevo, el tick viejo queda stale: por eso los juegos con tick neutralizan el timer al cambiar de fase (fishing re-registra un tick no-op tras atrapar).
- Games: quicks `COINFLIP` (2x, sin edge), `DICE` (numero exacto 6x, default over 2x), `HIGHERLOWER` (mult (2(1-edge))^aciertos, cartas sin emojis, redraw en empate, auto-cashout a 10 aciertos), `CRASH` (crashPoint=(1-edge)/r clamp [1.01,10000], animacion 1.15^n por segundo via tick, cashout bet*mult*(1-edge), barra con bloques), `MINES` (24 celdas + cobrar en 5 filas x 5 botones, mult=(1-edge)*prod((25-(i-1))/(25-b-(i-1)))), `BLACKJACK` (crupier se planta en 17, pago 1:1 / blackjack natural 1.5:1 / push devuelve, doble duplica betCoins de la sesion y debita otro GAME_WAGER, double-bust siempre pierde el jugador), `ROULETTE` (un solo cero, color/paridad/mitad 1:1, numero 35:1, animacion de giro con 2 edits ~650ms, el edge viene del cero, sin aplicar houseEdgePercent).
- `GameContext` expone `economy` (EconomyService) y `reply` (ephemeral en botones) ademas de edit/setState/tick/finish; `bet` es un getter sobre `session.betCoins` (refleja el doble del blackjack). Helper de cartas en `games/cards.ts` (sin emojis, palos en texto).
- `GifEngine` (Giphy): key `GIPHY_API_KEY` del .env (gitignored, placeholder en .env.example), cache 10 min, fallback a null (embed estatico). Sin key el sistema funciona igual.
- Comandos: `/coinflip`, `/dice`, `/higher-lower`, `/crash`, `/mines` en `apps/bot/src/commands/games.ts`. `CommandHandler.builder` ahora acepta `SlashCommandOptionsOnlyBuilder`.
- Los juegos usan `Math.random` (RNG de servidor); el RNG cripto (crypto.randomBytes) del plan queda para cuando se necesite fairness auditable.

### Minijuegos (Fases 6-7) y negocios

- `FISHING` (`games/FishingGame.ts`): picada random 2-6s (tick 500ms), boton Atrapalo con ventana de 3s (si expira, GAME_LOSS), pez por rareza ponderada (COMMON 45..MYTHIC 0.5), `FishCatch` (soldFor null) + menu Conservar (coleccion, payout 0) / Vender (payout baseValue, marca soldFor). Tras atrapar se re-registra un tick no-op para que el tick stale no resuelva la sesion como perdida mientras decide. Si no hay peces siembra via `seedDefaults` (idempotente).
- `TRIVIA` (`games/TriviaGame.ts`): pregunta random de `EconomyTriviaQuestion` (si no hay, seedDefaults), botones A-D en una fila, timer de 20s con tick de 1s (edit del countdown), acertar paga `reward` (GAME_WIN), fallar/timeout pierde. Respuesta correcta en verde en el embed final.
- `DUNGEON` (`games/DungeonGame.ts`): 5 etapas por turnos (sin tick), dificultad escala con `user.dungeonLevel` (HP 100+lvl*10, enemigo 50+lvl*20 con escala por etapa y boss 1.5x/1.3x), botones Atacar/Defender/Huir/Usar llave. Defender reduce el proximo golpe a la mitad. `Llave de cofre` (CONSUMABLE) cura al max y suma 40% de la apuesta al botin. Eventos al ganar etapa (cofre/trampa/herida). Morir o huir = GAME_LOSS. Boss: +1 dungeonLevel y 3+lvl gemas (`GEM_REWARD`) + payout del loot acumulado.
- `BusinessService`: comprar (baseCost, `SHOP_BUY`), upgrade (costo = baseCost * nivel, maxLevel), sweep perezoso de `nextPayoutAt` vencidos (paga `basePayout * level` por ciclo atrasado, `BUSINESS_PAYOUT`, avanza `nextPayoutAt += interval * ciclos`). `ownerId`/`userId` de `EconomyBusiness`/`FishCatch` son FK al ID del registro `EconomyUser` (cuid), NO el ID de Discord: resolver con `economy.ensureUser().id`.
- `LeaderboardService`: `top(guild, period WEEKLY|MONTHLY, by wallet|gems|netWorth, limit)` filtra por actividad en el ledger (`distinct userId` en el rango) y reusa `getLeaderboard`.
- Comandos: `/fishing /trivia /dungeon` en games.ts (con guard de peces/preguntas sembrados, sugieren `/economia setup`), y `/economia businesses list|buy|upgrade` (subcommand group) + opcion `periodo` en `/economia leaderboard`.
- Los juegos usan `Math.random` (RNG de servidor); el RNG cripto (crypto.randomBytes) del plan queda para cuando se necesite fairness auditable.

### Economia Fase 8: API, dashboard y herramientas admin

- API `apps/api/src/routes/economy.ts` bajo `/api/guilds/:guildId/economy/` (config, leaderboard, transactions, items, games, jobs, businesses, fish + catches, trivia/questions, players/:userId con adjust/reset, seed), detras de `requireGuildAdmin` y validators zod. Bridge `apps/bot/src/economy.ts` (mismo patron que suggestions/autoroles) delega en los servicios del bot; el dashboard necesita el bot online para lo que toca Discord (roles, efectos).
- Dashboard `apps/web/src/pages/EconomyPage.tsx` con tabs Config/Shop/Games/Jugadores/Transacciones/Ranking/Jobs/Negocios/Trivia/Peces; mocks en `api-client.ts` (previewJson) para correr sin backend. Ruta `economia`, seccion de nav "Economia" en `DashboardLayout`.
- Comando `/economia-admin` (`apps/bot/src/commands/economiaAdmin.ts`): grant, revoke, adjust (monto con signo), reset, item give/take (por nombre), game (toggle + min/max/edge). Gate `isGuildAdmin` en cada handler + `setDefaultMemberPermissions(0n)`. `ShopService.takeItem` revoca items (ledger `ADMIN_REVOKE`).
- `ECONOMY_ENABLED` (env, default true): si es `false`, los comandos de economia (`/economia`, `/economia-admin`, `/coinflip`, `/dice`, etc.) NO se registran en Discord aunque el codigo ya este desplegado. Render (`render.yaml`) lo setea a `false` hasta que el usuario habilite la economia. El schema completo (incl. tablas de economia) ya esta en prod; el flag solo controla la visibilidad de comandos.
- simulateFlow cubre la economia: seed idempotente, ledger (daily/work/grant/transfer con TAX 2% y `balanceAfter` consistente), shop (comprar/usar/vender + item ROLE con asignacion de rol), minijuegos (wager, cashout, perdida), negocios (buy/upgrade/sweep) y leaderboards. Para que `announce`/`terminate` de postulaciones pasen en sim, el mock del client necesita `channels.fetch` y `users.fetch` (sendTicketAndDm los usa; si fallan, `announced`/`notified` revierten a false).
- Postulaciones: al abrir un ticket de postulacion se crea `Application` PENDING con answers `[]` y se publica el formulario en texto (`STAFF_MODERATOR_APPLICATION_FORM`) en el canal. El path de modal (`application-start:`/`onStart`/`onSubmit`/`buildAnswerEmbeds`) quedo sin publicarse desde ningun flujo real (codigo muerto candidato a limpieza; el modal submit contra un ticket de postulacion responde "Ya enviaste").

## Seguridad (decisiones estables)

- `requireGuildAdmin` (plugins/auth.ts) valida `guildId` como snowflake `/^\d{17,20}$/` antes de cualquier logica; TODAS las rutas con `:guildId` pasan por el plugin.
- PUT de config escribe `auditLog` con `action: CONFIG_UPDATED`, `actorId` SIEMPRE de la sesion (nunca del body) y `details.fields` solo con nombres de campos.
- El PUT de roles de actividad valida con zod (`activityRoleUpdateSchema`) y `request.body ?? {}` (no crashea con body vacio). Rate limits de moderacion con `moderationRateLimitsSchema` (1-120 por minuto y accion).
- Anti-spam en el bot: cooldown 2s por `userId:suggestionId` en votos y 2s por canal en logs de mensajes. Maps en memoria con limpieza lazy (`apps/bot/src/util/expiry.ts`, umbral 256 entradas). El sweep del RateLimiterService corre SOLO al insertar clave nueva.
- Defense in depth: el user-app `Moderar` filtra las acciones por rol, y los handlers de botones/modales/selects re-verifican permisos al ejecutar (no confian en el customId).
- CSP en `apps/api/src/server.ts`: script-src 'self', style-src 'self' 'unsafe-inline' https://fonts.googleapis.com (el index.html carga Google Fonts), img-src https: (CDN de Discord), font-src https://fonts.gstatic.com, frame-ancestors 'none'. El fondo usa un video same-origin y el liquid-glass data: + style inline (cubiertos).
- Auditoria visible: `GET /api/guilds/:guildId/audit` (paginada, filtro por prefijo de accion y userId) + pagina Auditoria en el dashboard (nav Modulos).

## Pendientes del usuario

- Guild ID del servidor de Discord y rol de moderacion para ping de tickets.
- Invitar el bot al servidor (permisos minimos).
- Setear `PUBLIC_URL` real en `.env` (hoy placeholder; en Render ya apunta a `https://central-dev-jcyi.onrender.com`).
- Monitor keep-alive de UptimeRobot para el servicio de Render.
- Los pickers de canales/roles fallan con 503 si el bot no esta online en el servidor; se muestra aviso en el dropdown.
