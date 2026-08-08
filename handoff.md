# Handoff

## Objetivo
Dev Command Center: consola de logs del bot en vivo (SSE) + metricas + simulador de flujo desde el dashboard, tooling de scripts y simulador por areas. Plan `dev_command_center_e10450bb.plan.md` completado.

## Estado actual
### Aplicado y commiteado
- `1145032` "dev corner: pagina y rutas /dev para ver el bot sin adivinar": `apps/bot/src/devLog.ts` (ring buffer 500, subscribe/history, `devDestination`), loggers pino de bot/api con multi-stream al buffer, hook de interacciones con `event:true`, rutas `/api/dev/*` (status, logs history, SSE con heartbeat, health, simulate en child process con lock 409), `DevPage.tsx` con consola SSE + metricas + boton de simulacion, nav solo-owner, `devEnabled` en env de api.
- `303009e` "simulateFlow por areas y sin ruido de dev": `SIM_REPORT` JSON, exit code correcto, `--filter` por area, scripts root `dev:test`, `sim`, `sim:reset`, `db:push` y export `@central-dev/bot/devLog`.
- `23dc14a` "fix: sim end-to-end con auto-heal y ruta del bot bien en prod" (PUSHED a origin/main, ver Notas): fix de `botRoot` en `apps/api/src/routes/dev.ts` (`../../../bot`, en build `../../bot` caia en `apps/api/bot` = ENOENT) y auto-heal de la sim DB en simulateFlow (si falta `packages/db/prisma/sim-flow.db` corre `pnpm db:push` con `DATABASE_URL=file:./sim-flow.db`).
- Validado: `pnpm -r build` OK (5 paquetes); `pnpm sim` completo 136 PASS / 0 FAIL; filtros por area OK; auto-heal verificado (crea solo si falta); smoke de `/api/dev/*` 14/14 incluyendo simulacion end-to-end con pid real y `SIM_REPORT` parseado; modo desactivado (sin flag) devuelve 404.
- memory.md: seccion "Dev Command Center" agregada con decisiones estables.

### Archivos en vuelo / pendiente de RENDER
- NADA de esta tarea queda en vuelo.
- Otra sesion trabaja en paralelo sobre el mismo repo: schema con giveaways/quests/achievements/backups + migracion `20260813000000_retention_backups` + `packages/db/src/index.ts`. NO tocar; sigue sin commitear en local.

## Intentos fallidos
- Smoke de simulate: el spawn con `cwd` inexistente (botRoot mal calculado en build) daba ENOENT; en dev (tsx) funcionaba por coincidencia de nivel. Fix: `../../../bot`.
- Flakes del sim por precision de segundos de SQLite en `orderBy createdAt desc` (desempataba arbitrario); resuelto extrayendo el canal del reply `<#id>`. CustomId de discord.js v14 vive en `data.custom_id`. Flujo de reseñas necesitaba staff detectado en DB.
- Correr full sim y filtros en paralelo contra el mismo `sim-flow.db`: locks de SQLite generaban FAIL falsos. Correr secuencial.

## Siguiente paso
- El usuario pidio NO pushear mas sin su permiso explicito (solo commit local). La regla git-phase-commits dice commit+push, pero la voluntad del usuario prima: preguntar antes de cada push.
- Decidir que hacer con el trabajo de la otra sesion (schema retention_backups) cuando el usuario lo pida.

## Notas
- El push `23dc14a` se hizo siguiendo git-phase-commits; el usuario lo senalo como no autorizado. De aqui en mas: solo commit, push previa consulta.
- `devLog` activo salvo NODE_ENV=production (forzable con `DEV_COMMAND_CENTER=true`). Las rutas `/api/dev/*` devuelven 404 sin `devEnabled`.
- La simulacion corre sobre `sim-flow.db` (SQLite), nunca toca la DB real de dev ni prod.
