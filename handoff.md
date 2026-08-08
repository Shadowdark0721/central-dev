# Handoff

## Objetivo
Pushear a produccion el pack de retencion + backups (y los cambios pendientes de sugerencias/auditoria) y verificar en Render que funcione.

## Estado actual
### Funciona (validado)
- `git push origin main`: HEAD `8185233` (`dd48a9d` + commit nuevo `8185233`) en origin/main.
- Deploy automatico de Render (`new_commit`) con el clon arreglado: `dep-d9rnjv8ae00c73a6ff10` **live** (commit `8185233`).
- Health check prod: `HTTP 200` en `https://central-dev-sljc.onrender.com/api/health`.
- Logs recientes de prod: **sin errores** (no mas `P2021: table does not exist` en sweeps).
- DB prod (Supabase) al dia: creadas las 10 tablas de retencion/backups (`GuildGiveaway`, `GuildGiveawayEntry`, `GuildDailyQuest`, `GuildDailyQuestCompletion`, `Achievement`, `AchievementUnlock`, `GuildSeasonalEvent`, `GuildBackup`, `GuildBackupAsset`, `GuildBackupSchedule`) + 4 enums nuevos (`GiveawayStatus`, `GiveawayPrizeType`, `DailyQuestType`, `SeasonalEventStatus`) + 4 valores nuevos en `EconomyTransactionType` (`GIVEAWAY_PRIZE`, `QUEST_REWARD`, `ACHIEVEMENT_REWARD`, `EVENT_REWARD`).

### No funciona
- Nada conocido en el flujo principal.

### Sin probar
- Restore/clone contra Discord real (solo sim + build). El restore de mensajes por webhook con 429 real, los posts de foro como threads y el clonado a un guild real no se probaron en vivo: requiere bot online con `BOT_PROFILE=test` en Central Dev Tests.
- En prod las features de retencion/backups estan apagadas: `RETENTION_ENABLED=false` y `BACKUPS_ENABLED=false` en render.yaml (igual que ECONOMY_ENABLED). Los sweeps no deberian fallar porque las tablas ya existen, pero hay que habilitar los flags para que la gente los use.

## Archivos en vuelo
- Nada pendiente de commitear (git status limpio). Commits: `8185233` (duracion del sorteo antes que el valor + backup UI con palabras humanas) y `dd48a9d` (sugerencias con nombre y apellido en la auditoria).

## Cambios de sesion
- Detectado: deploys automaticos de Render fallaban desde el 2026-08-07 23:17 por `could not read Username for 'https://github.com'` (Render perdio acceso al repo privado).
- Deploy manual via API (`POST /services/srv-d9qj8a142hec73eeg64g/deploys`) para probar el clon: **clono OK** (commit `dd48a9d`) y quedo `live`. Tras eso el push nuevo (`8185233`) disparo auto-deploy `new_commit` que tambien clono OK.
- Creadas en Supabase prod (Management API, `POST /v1/projects/lljiyafofhjqlwkssbdt/database/query` con `SUPABASE_ACCESS_TOKEN`): las 10 tablas de retencion/backups + enums + valores de enum, via `prod-retention-backups.sql` (archivo temporal local, se puede borrar).

## Intentos fallidos
- MCP de Render (`user-render`) autenticado con la cuenta legacy (``, workspace `tea-d60rpdkhg0os73f79740`) en vez de la de prod (``, `tea-d9q0ufugekts73c99m40`): todos los calls MCP daban 403/404. Workaround: usar la REST API de Render directo con `RENDER_API_KEY` del `.env` local (funciona perfecto).
- PowerShell con `&&` no soportado (version vieja) -> usar `;` o comandos separados.
- `Invoke-WebRequest` con headers custom tiraba NullReference -> usar `curl.exe`.
- Comillas dentro de JSON para Supabase: PowerShell escapaba mal -> usar `ConvertTo-Json` + archivo `supabase-query.json` + `--data-binary @file`.

## Siguiente paso
- Decidir si habilitar en prod los flags `RETENTION_ENABLED`, `BACKUPS_ENABLED` y `ECONOMY_ENABLED` (hoy false en render.yaml) y probar en vivo en Central Dev Tests antes de eso.
