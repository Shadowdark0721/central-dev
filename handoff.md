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

## Bloqueado

La migracion en prod (Supabase) NO se aplico: el `SUPABASE_ACCESS_TOKEN` del `.env` no tiene acceso al proyecto `lljiyafofhjqlwkssbdt` (403 en Management API; sus proyectos son otros dos) y la conexion directa/pooler no completa handshake desde local (`db.<ref>` ENOTFOUND, pooler `P1001`). Falta correr el SQL de `packages/db/prisma/migrations-postgres/20261204000000_recruit_filter/migration.sql` en el SQL editor de Supabase.

## Siguiente paso unico

Aplicar ese SQL en el SQL editor, despues `POST https://api.render.com/v1/services/srv-d9qj8a142hec73eeg64g/deploys` con `RENDER_API_KEY`, y crear la regla desde el dashboard: tipo "Reclutamiento fuera de canal", canal correcto `🤝colaboraciones`, canon exento el mismo, frases vacias (defaults). No desplegar antes de aplicar el SQL: sin las columnas nuevas, `automodRule` rompe y el dashboard de AutoMod devuelve error.
