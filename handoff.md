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
- **Build command de Render corregido**: se quito `corepack enable` (fallaba por EROFS en /usr/bin de Render). Ahora: `pnpm install && pnpm --filter @central-dev/db generate && pnpm -r build`. `healthCheckPath: /api/health`.
- **Dashboard con estilo liquid glass**: motor SVG feDisplacementMap + aberracion cromatica en `apps/web/src/lib/liquidGlass.ts`, fondo animado aurora/mesh/orbs en `LiquidBackground.tsx`, clase `liquid-glass` aplicada a login, sidebar, cards, tablas y paneles. Fallback a blur simple sin soporte SVG.
- **Video de fondo**: `hypnotic-eyes.mp4` (comprimido de 50.8MB a 0.7MB con ffmpeg) servido desde `apps/web/public/media/` como capa base del `LiquidBackground`, con `.liquid-bg-base` como wash y ocultando aurora/orbs/mesh/rays cuando hay video.
- **Fuentes del SelfBot**: Space Grotesk (body), Oxanium (titulos) e IBM Plex Mono (mono) via Google Fonts, configuradas en `index.html` y en el `@theme` de `index.css`.
- **Filtrado de servidores por bot**: el callback OAuth consulta `getBotGuilds()` del bot, deja solo los guilds donde el bot esta (si el bot corre) y ordena primero los que el bot puede gestionar canales. `ManageableGuildDTO` ahora trae `botReady` y `botCanManage`, y la lista los muestra con badges "Bot listo" / "Sin permisos".
- **UptimeRobot monitor**: `central-dev-api` (ID 803675730), HTTP GET a `/api/health`, intervalo 300s, estado UP.
- **OAuth2 redirect_uri**: el usuario agrego `https://central-dev-jcyi.onrender.com/api/auth/discord/callback` en el Developer Portal de Discord. Discord ya acepta el redirect (verificado: muestra la pagina de login normal).
- Repo en GitHub con commits pusheados a `main`.

### No funciona
- Bot sin probar contra Discord real (falta invitar el bot, Guild ID, rol de moderacion).
- Login completo del dashboard sin probar de punta a punta (requiere la cuenta del usuario).

### Sin probar
- Login real del dashboard de punta a punta (OAuth + callback + sesion).
- Flujo completo de tickets y autoroles en un servidor real.

## Archivos en vuelo

- `c:\Central Dev\apps\web\src\lib\liquidGlass.ts` — motor liquid glass (nuevo).
- `c:\Central Dev\apps\web\src\components\LiquidBackground.tsx` — fondo animado + video `hypnotic-eyes.mp4`.
- `c:\Central Dev\apps\web\public\media\hypnotic-eyes.mp4` — video de fondo comprimido (0.7MB, 960x540 24fps).
- `c:\Central Dev\apps\web\src\index.css` — clases liquid glass + keyframes + fuentes (Space Grotesk/Oxanium/IBM Plex Mono).
- `c:\Central Dev\apps\bot\src\clientStore.ts` — ahora exporta `getBotGuilds()` con permisos del bot; nuevo export `./clientStore` en package.json.
- `c:\Central Dev\apps\api\src\routes\auth.ts` — filtrado de guilds por presencia del bot y priorizacion por permisos.
- `c:\Central Dev\render.yaml` — buildCommand sin corepack.
- `c:\Central Dev\packages\db\prisma\migrations-postgres\20260806070000_init\migration.sql` — regenerado limpio (UTF-8).
- `c:\Central Dev\.env` — secreto, no subir. `RENDER_API_KEY` de Central Dev no ve los servicios de Render (los maneja la key del plugin en `mcp.json`, cuenta ``).

## Cambios de sesion

- Se filtran los servidores a administrar por presencia real del bot (y se prioriza donde el bot puede gestionar canales) en el callback OAuth.
- Se agrego el video `hypnotic-eyes.mp4` como fondo del dashboard (copiado del SelfBot, comprimido con ffmpeg de 50.8MB a 0.7MB).
- Se cambiaron las fuentes a las del SelfBot: Space Grotesk (body), Oxanium (titulos), IBM Plex Mono (mono).
- Se corrigio el build command del servicio de Render (sin corepack) via API.
- Se descubrio el pooler correcto de Supabase (aws-1, no aws-0) y se actualizo `DATABASE_URL` en Render.
- Se aplico la migracion postgres a Supabase via Management API.
- Se regenero `migration.sql` con encoding UTF-8 limpio.
- Se aplico el estilo liquid glass al dashboard (receta de la regla, tomando como referencia el SelfBot solo para el estilo).

## Intentos fallidos

- Host `aws-0-us-west-2.pooler.supabase.com` | Resultado: "tenant/user not found" | Por que: el proyecto no esta en el cluster aws-0. Solucion: `aws-1-us-west-2`.
- PATCH de env vars con POST/PUT en `/services/{id}/env-vars` | Resultado: 405 | Por que: Render exige PATCH; se uso el MCP `update_environment_variables`.
- PATCH buildCommand en `serviceDetails.buildCommand` | Resultado: no aplicaba | Por que: los campos van anidados en `serviceDetails.envSpecificDetails.buildCommand`.
- Conexion directa `db.<ref>.supabase.co` | Resultado: ENOTFOUND | Por que: IPv6-only; usar pooler.
- `corepack enable` en buildCommand de Render | Resultado: EROFS read-only en /usr/bin | Por que: Render gestiona pnpm solo; se elimino del comando.

## Siguiente paso

Verificar en produccion que el dashboard muestra el video de fondo, las nuevas fuentes y la lista de servidores filtrada por presencia del bot (con badges "Bot listo" / "Sin permisos"). Despues: invitar el bot al servidor, setear `DISCORD_GUILD_ID` y `ADMIN_ROLE_IDS` en Render, y probar el flujo de tickets/autoroles con Discord real.
