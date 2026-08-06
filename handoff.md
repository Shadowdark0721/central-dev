# Handoff — Central Dev

## Objetivo

Subir add/remove de miembros de ticket (slash + context menus) a produccion y al bot de tests.

## Estado actual

### Hecho
- Commit `ac6e243` en `main` (feature) + `deployEnv` helper. Push a origin/main.
- Render prod: deploy de `ac6e243` en curso/auto (autoDeploy).
- Comandos Discord registrados en **ambas** apps: `PROD_COMMANDS_OK 8` y `TEST_COMMANDS_OK 8` (slash + 4 context menus User/Message).

### Como repetir deploy de comandos
```bash
pnpm --filter @central-dev/bot exec tsx scripts/deployEnv.ts prod
pnpm --filter @central-dev/bot exec tsx scripts/deployEnv.ts test
```

## Archivos en vuelo
- Ninguno critico. Quedan untracked basura local `.tmp_*`.

## Intentos fallidos
- `tsx -e` con top-level await fallo (cjs). Se uso `scripts/deployEnv.ts`.

## Siguiente paso
Esperar Render live. Probar `/ticket add|remove` y Apps en prod y en el bot de tests.
