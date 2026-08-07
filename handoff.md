# Handoff

## Objetivo
Restringir el acceso al dashboard para que SOLO el dueno del bot (Discord `1451323308871254138`) pueda entrar; nadie mas, ni siquiera con permisos de administrador en Discord.

## Estado
- Deploy `live` en `https://central-dev-sljc.onrender.com` (commit `fea8842`), health `{"status":"ok"}` HTTP 200, web sirviendo `/` y `/api/health` OK.
- Gate de acceso en 3 capas:
  - `apps/api/src/routes/auth.ts` (callback OAuth): si `me.id` no esta en `OWNER_DISCORD_USER_IDS`, no emite sesion y redirige a `/login?error=denied`.
  - `apps/api/src/plugins/auth.ts` (`requireAuth` y `requireGuildAdmin`): rechazan cualquier `session.sub` que no sea el owner (invalida tokens emitidos antes del fix).
  - `apps/web/src/pages/LoginPage.tsx`: muestra aviso "Acceso denegado" si llega `?error=denied`.
- `OWNER_DISCORD_USER_IDS` tipado como `readonly string[]` en `packages/shared/src/constants.ts` (antes `as const`, rompia `includes()` en la API); se simplifico el cast en `apps/bot/src/util/admin.ts`.
- Typecheck OK en `apps/api`, `apps/bot`, `apps/web` y rebuild de `@central-dev/shared`.

## Archivos en vuelo
- Scripts temporales en `%TEMP%`: `central-dev-check-deploy.mjs`, `central-dev-check-logs.mjs`, `central-dev-check-logs2.mjs`. Borrar tras confirmar.
- Untracked en el repo: `apps/bot/scripts/.tmp_patch_convert_menu.mjs`, `apps/bot/scripts/.tmp_seed_images.mjs` (temporales de una tarea anterior, no commiteados).

## Intentos fallidos
- Push a GitHub fallo una vez por red (timeout a github.com:443); reintento OK.
- `import "dotenv/config"` desde script en `%TEMP%` no resuelve paquete (node no ve node_modules del workspace); se uso `node --env-file="<repo>\.env"`.
- Parametro de logs de Render: `from` no existe, es `startTime`.

## Siguiente paso
- Probar el login real en el dashboard como owner (deberia entrar) y desde otra cuenta (deberia volver al login con aviso).
- Borrar scripts temporales de `%TEMP%` y los `.tmp_*.mjs` untracked del repo.
- Legacy de la migracion anterior: borrar el servicio `srv-d9q2jmrm8hqs73drjqsg` de la cuenta emmanuel (sigue suspendido).
