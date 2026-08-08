# Handoff

## Objetivo
Plan `retencion_y_backups_d8553be9.plan.md`: pack de retencion (sorteos, misiones diarias, logros, eventos por temporada) + sistema de backups por plantillas con restauracion via webhooks y clonado a servidor nuevo. Ejecutado COMPLETO, incluyendo el alcance ampliado que pidio el usuario (historial de mensajes + clonar a otro guild).

## Estado actual
### Funciona (validado)
- `pnpm -r build` OK en los 5 paquetes.
- `pnpm sim` completo: **171 PASS / 0 FAIL** (retencion 17 + backups 18 incluidos). Sim reset y re-corrida post-code-review: igual 171/0.
- Paginas nuevas verificadas en preview (vite 5173): Sorteos, Misiones (tabs Misiones/Logros) y Backups renderizan sin errores de consola.
- Review de codigo aplicado: `reroll` ahora paga premios; hooks de logros gateados por `RETENTION_ENABLED`; codigo muerto removido (`questProgress`/`progressOf`/`RetentionQuestConfig`, `createSeasonalEventFromInteraction`, `GIVEAWAY_PRESETS`); clone escribe AuditLog `BACKUP_CLONED`; BackupsPage deshabilita crear schedule sin componentes; mock de preview para DELETE de backup.

### No funciona
- Nada conocido en el flujo principal.

### Sin probar
- Restore/clone contra Discord real (solo sim + build). El restore de mensajes por webhook con 429 real, los posts de foro como threads y el clonado a un guild real no se probaron en vivo: requiere bot online con `BOT_PROFILE=test` en Central Dev Tests.
- En prod las features estan apagadas: `RETENTION_ENABLED=false` y `BACKUPS_ENABLED=false` en render.yaml (igual que ECONOMY_ENABLED).

## Archivos en vuelo
- TODOS los cambios de esta tarea siguen SIN commitear en local (ver git status). Nada pusheado.

## Cambios de sesion
- `packages/db/prisma/schema.prisma` + `schema.postgres.prisma`: `GuildBackup` gana `structureJson` (String, default "{}"), `includeMessages`, `iconBase64`, `iconContentType`.
- Migraciones nuevas `20260814000000_backup_messages` (SQLite + Postgres). `pnpm db:generate` y `pnpm db:push` (dev.db) ya corridos.
- `packages/db/src/index.ts`: exporta `MemberStats` y `MemberActivityDay` (faltaban y rompian el build del bot).
- `apps/bot/src/modules/backups/BackupService.ts` REESCRITO: capture guarda la estructura real en `structureJson` (fix del bug donde se perdia), captura mensajes (limit 100/canal + threads activos de foros) con adjuntos como assets ATTACHMENT, icono; restore con webhooks (`sendWithRetry` 429, `threadId` en las options — verificado en typings v14); `cloneToGuild` aplica a guild nuevo + setName/setIcon + audit.
- `apps/bot/src/retention.ts` bridge: `backupCapture` acepta `includeMessages`; nuevo `backupClone`.
- `apps/api/src/routes/backups.ts`: endpoint `POST .../backups/:backupId/clone` (valida snowflake), `includeMessages` en create, list/detail sin `structureJson`.
- `apps/bot/src/env.ts`: `retentionEnabled`/`backupsEnabled`. `commands/index.ts` gatea retentionCommands. `boot.ts` gatea starts de sweeps. `render.yaml`: flags a false.
- Hooks de logros gateados: ActivityService (usa `envConfig` porque ahi `config` es la config del Guild), DailyService, WorkService.
- `apps/bot/scripts/simulateFlow.ts`: resetDb con las 10 tablas nuevas; mocks (`permissions.bitfield` en roles, `roles.create`, `channels.create`, `createWebhook`, `targetGuildRef`); secciones `secRetencion` y `secBackups`; areas de filtro `retencion` y `backups`.
- Web: `GiveawaysPage.tsx` reescrita (estaba corrupta con NUL bytes, 9984 bytes de `\0`), `QuestsPage.tsx` y `BackupsPage.tsx` nuevas; rutas en `App.tsx`; nav (seccion Retencion + Backups en Modulos); mocks de preview en `api-client.ts`.

## Intentos fallidos
- Sim primera corrida: `logros sembrados got 0` porque los hooks de economia ya sembran logros antes de `secRetencion` (assertion asumia estado limpio) -> check cambiado a idempotencia; `sorteo publicado messageId null` porque el objeto devuelto por `create()` es pre-publish -> re-query a DB; crash `permissions.bitfield` por roles mock sin `permissions` -> agregado al mock.
- Build: `Webhook.send` con `threadId` en options (revisado: SI existe en `WebhookMessageCreateOptions` de discord.js v14 instalada); `TextBasedChannel` incluye `PartialGroupDMChannel` sin `send` -> cast en publish/announceWinners; `config` shadowing en ActivityService -> import como `envConfig`.

## Siguiente paso
- Commitear la fase en local (mensaje con humor, sin emojis) y preguntar al usuario si pushea a origin/main (regla: sin push sin permiso explicito).
- Probar en vivo con `BOT_PROFILE=test` en Central Dev Tests: `/sorteo crear`, `/misiones`, `/logros`, y un backup con restore/clone reales antes de habilitar en prod.
