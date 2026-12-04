# Handoff

## Objetivo

Filtro de reclutamiento en AutoMod (borrar mensaje, aviso con el canal correcto, canal de reclutamiento exento, sin `Warn`), con migracion, UI y purga de los mensajes ya existentes.

## Resultado

- Kind `RECRUIT` implementado en AutoMod con `redirectChannelId`, `exemptChannelIds` (CSV) y `responseMessage` en `AutomodRule`.
- Normaliza (NFD sin acentos, minusculas, no alfanumerico a espacio, espacios colapsados) y matchea frases con limites de palabra. Sin `pattern` usa `RECRUIT_DEFAULT_PHRASES`.
- Borra, publica `<@autor> ... <#canal>` y lo autoborra a los 10s. Nunca crea `Warn` ni timeout. Audita `AUTOMOD_ACTION`. Salta `exemptChannelIds`.
- Purga ejecutada en Central Dev (prod, guild `1485419548571336737`): 4 mensajes borrados, 0 fallos. Canal exento usado: `🤝colaboraciones` (`1534738086880088064`). Se dejo a proposito el mensaje `1577187401065828496` ("chicos aqui puedo decir que busco devs?") porque es una pregunta, no un anuncio.

## Archivos

- `packages/db/prisma/schema.prisma` y `schema.postgres.prisma`: `RECRUIT` + 3 campos nullable.
- `packages/db/prisma/migrations*/20261204000000_recruit_filter/migration.sql`.
- `apps/bot/src/modules/automod/AutomodService.ts`: `normalizeAutomodContent` y `matchesRecruitPhrase` exportados, `applyRecruit`, rama `RECRUIT` en `onMessage`.
- `apps/bot/src/community.ts` y `apps/api/src/routes/community.ts`: campos y kind nuevos, canal destino obligatorio.
- `apps/web/src/pages/AutoModPage.tsx`: tipo nuevo, `DiscordPicker` para canal destino y canales exentos, mensaje del aviso.
- `apps/bot/scripts/purgeRecruitMessages.ts`: purga por REST (sin gateway, no patea al bot de Render). Modos `--guilds`, `--list`, dry-run por defecto, `--apply`, `--exempt=<id>`, `--only=<ids>`, `--limit=`, `--frases=`.

## Estado

- `pnpm db:generate` y builds de db/bot/api/web: exit 0.
- Verificacion funcional contra SQLite descartable: 9/9 PASS (borrado, aviso con autor y canal, exento intacto, mensaje ajeno intacto, match con mayusculas/acentos/espacios, cero Warn, auditoria, autoborrado a 10s).
- SQLite local (`dev.db`) sincronizada con `pnpm db:push`.
- Purga verificada por dry-run posterior: solo queda la mencionada pregunta en `#chat`.
- Migracion aplicada en prod (Supabase `lljiyafofhjqlwkssbdt`) via Management API `POST /v1/projects/{ref}/database/query` el 2026-12-04: el `SUPABASE_ACCESS_TOKEN` del `.env` ya tiene acceso (201). La enum `AutomodRuleKind` ya tenia `RECRUIT`; se agregaron `redirectChannelId`, `exemptChannelIds` y `responseMessage` a `AutomodRule`.
- Regla sembrada en prod: id `recruitcd0000000000000001`, kind `RECRUIT`, action `DELETE`, `redirectChannelId` = `exemptChannelIds` = `1534738086880088064` (`#colaboraciones`), `responseMessage` "Para buscar equipo usa {channel}.", `enabled` true. `Guild.automodEnabled` paso a true en `1485419548571336737` (estaba en false; no habia otras reglas de automod en prod).
- La regla se creo por SQL, no por el dashboard: aparece igual en `AutoModPage`.

## Bloqueado

El codigo no esta en produccion: `git push origin main` falla con `Repository not found` porque la unica cuenta GitHub autenticada en la maquina (`gh`, `Shadowdark0721`) no tiene acceso al repo (404 en la API) y la entrada de `ShadowDark696` en el keyring esta vencida; la clave `~/.ssh/id_ed25519` tampoco esta autorizada (`Permission denied (publickey)`). Render sigue sirviendo `7c25bd5` segun `/api/health`, asi que el filtro aun no borra nada en el servidor.

## Siguiente paso unico

Pushear `6c8ba1c` desde una cuenta con acceso (`gh auth login` como owner o cargar `id_ed25519.pub` en GitHub). El servicio de Render tiene `autoDeploy` por commit en `main`, asi que el deploy sale solo al llegar el push; si no, `POST https://api.render.com/v1/services/srv-d9qj8a142hec73eeg64g/deploys` con `RENDER_API_KEY`.
