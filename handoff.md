# Handoff

## Objetivo

Construir `central-dev`, un monorepo TypeScript que controla un servidor de Discord (sistema de tickets + autoroles), con bot discord.js, API Fastify y dashboard React, desplegado en Render con base de datos Supabase. El plan `central_dev_architecture_c4451ff3.plan.md` es la guia.

## Estado actual

### Funciona
- Monorepo completo: `packages/db`, `packages/shared`, `apps/bot`, `apps/api`, `apps/web`.
- Build total en verde (`pnpm -r build`).
- **Deploy en Render LIVE**: web service `central-dev` en `https://central-dev-jcyi.onrender.com`. API `/api/health` responde `{"status":"ok"}`, dashboard responde y redirige a `/login`.
- **Migracion aplicada a Supabase**: las 10 tablas (AdminRole, AuditLog, DashboardUser, Guild, GuildJoinRole, ReactionRoleEntry, ReactionRoleMessage, Ticket, TicketMessage, TicketReason) se crearon via Management API.
- **Supabase pooler corregido**: el proyecto vive en `aws-1-us-west-2.pooler.supabase.com:6543` (el `aws-0` da "tenant/user not found"). URL con `?pgbouncer=true&connection_limit=1`.
- **Build command de Render corregido**: `pnpm install && pnpm --filter @central-dev/db generate && pnpm -r build`. `healthCheckPath: /api/health`.
- **Dashboard con estilo liquid glass**: motor SVG feDisplacementMap + aberracion cromatica en `apps/web/src/lib/liquidGlass.ts`, fondo animado aurora/mesh/orbs en `LiquidBackground.tsx`. Fallback a blur simple sin soporte SVG.
- **Video de fondo**: `hypnotic-eyes.mp4` servido desde `apps/web/public/media/` como capa base del `LiquidBackground`.
- **Fuentes del SelfBot**: Space Grotesk (body), Oxanium (titulos) e IBM Plex Mono (mono).
- **Filtrado de servidores por bot**: el callback OAuth consulta `getBotGuilds()` del bot, deja solo los guilds donde el bot esta y prioriza los que puede gestionar canales. Badges "Bot listo" / "Sin permisos".
- **Pickers de canales/roles en el dashboard**: nuevos `DiscordPicker` con busqueda (canales agrupados por categoria, roles con dot de color) que reemplazan los inputs de pegar ID en ConfigPage (general, razones, autoroles, reaction roles). Cargados desde `GET /api/guilds/:guildId/resources` (modulo `apps/bot/src/guildResources.ts`).
- **UptimeRobot monitor**: `central-dev-api` (ID 803675730), estado UP.
- **OAuth2 redirect_uri**: `https://central-dev-jcyi.onrender.com/api/auth/discord/callback` aceptado por Discord.
- Repo en GitHub con commits pusheados a `main`.

### No funciona
- Bot sin probar contra Discord real (falta invitar el bot, Guild ID, rol de moderacion).
- Login completo del dashboard sin probar de punta a punta (requiere la cuenta del usuario).

### Sin probar
- Pickers de canales/roles contra un servidor real con el bot online (sin invitarlo devuelven 503 con aviso en el dropdown).
- Login real del dashboard de punta a punta (OAuth + callback + sesion).
- Flujo completo de tickets y autoroles en un servidor real.

## Archivos en vuelo

- `c:\Central Dev\apps\bot\src\guildResources.ts` — nuevo: `getGuildResources()` lista canales (con tipo, parentId, posicion) y roles (color, posicion, managed) del servidor.
- `c:\Central Dev\apps\bot\package.json` — nuevo export `./guildResources`.
- `c:\Central Dev\apps\api\src\routes\resources.ts` — nuevo: `GET /guilds/:guildId/resources` (requireGuildAdmin, 503 si el bot no responde).
- `c:\Central Dev\apps\api\src\routes\index.ts` — registrada `resourcesRoutes`.
- `c:\Central Dev\apps\web\src\lib\useGuildResources.ts` — nuevo hook con cache por guildId.
- `c:\Central Dev\apps\web\src\components\DiscordPicker.tsx` — nuevo picker reutilizable (single/multiple, canales por tipo, roles por grupo, busqueda por nombre o ID).
- `c:\Central Dev\apps\web\src\pages\ConfigPage.tsx` — inputs de IDs reemplazados por `DiscordPicker` en General, Reasons, Autoroles y AddEntryForm.
- `c:\Central Dev\memory.md` — agregada la convencion de los pickers.

## Cambios de sesion

- Se agregaron pickers de canales/roles al dashboard de Central Dev, inspirados en los del SelfBot, para dejar de configurar con IDs pegados a mano.
- Backend: modulo `guildResources.ts` en el bot + ruta `resources.ts` en la API con auth de guild admin.
- Frontend: `useGuildResources` (con cache) + `DiscordPicker` (agrupa canales por categoria, roles regulares vs integraciones, chips de seleccion, limpiar, busqueda por nombre o ID).
- Se reindexo el grafo de `C-Central-Dev` tras los cambios.

## Intentos fallidos

- Host `aws-0-us-west-2.pooler.supabase.com` | Resultado: "tenant/user not found" | Por que: el proyecto no esta en el cluster aws-0. Solucion: `aws-1-us-west-2`.
- PATCH de env vars con POST/PUT en `/services/{id}/env-vars` | Resultado: 405 | Por que: Render exige PATCH; se uso el MCP `update_environment_variables`.
- PATCH buildCommand en `serviceDetails.buildCommand` | Resultado: no aplicaba | Por que: los campos van anidados en `serviceDetails.envSpecificDetails.buildCommand`.
- Conexion directa `db.<ref>.supabase.co` | Resultado: ENOTFOUND | Por que: IPv6-only; usar pooler.
- `corepack enable` en buildCommand de Render | Resultado: EROFS read-only en /usr/bin | Por que: Render gestiona pnpm solo; se elimino del comando.
- TypeScript en `DiscordPicker` con union `GuildChannelInfo | GuildRoleInfo` | Resultado: TS2339/TS7006 | Por que: TS no estrechaba la union segun `kind`. Solucion: dividir los pipelines de canales y roles en memos separados (`channels`/`roles`, `channelGroups`/`roleGroups`).

## Siguiente paso

Verificar los pickers en produccion con el bot online en el servidor (invitarlo, setear `DISCORD_GUILD_ID` y `ADMIN_ROLE_IDS` en Render) y confirmar que se ven los canales y roles reales al configurar el panel, tickets y autoroles.
