# Handoff

## Objetivo

Filtro de reclutamiento en AutoMod (borrar mensaje, aviso con el canal correcto, canal de reclutamiento exento, sin `Warn`), con migracion, UI, purga de los mensajes viejos y deploy en produccion.

## Resultado

- Kind `RECRUIT` en AutoMod con `redirectChannelId`, `exemptChannelIds` (CSV) y `responseMessage` en `AutomodRule`.
- Normaliza (NFD sin acentos, minusculas, no alfanumerico a espacio, espacios colapsados) y matchea frases con limites de palabra. Sin `pattern` usa `RECRUIT_DEFAULT_PHRASES`.
- Borra, publica `<@autor> ... <#canal>` y lo autoborra a los 10s. Nunca crea `Warn` ni timeout. Audita `AUTOMOD_ACTION`. Salta `exemptChannelIds`.
- Purga en prod (guild `1485419548571336737`): 4 mensajes borrados en la primera pasada y 6 mas en la segunda (ya con el matcher nuevo), 0 fallos, sobre 17 canales. Se dejaron a proposito las dos preguntas: `1577187401065828496` ("chicos aqui puedo decir que busco devs?") y `1573282407795396750` ("y donde busco un equipo para mi proyecto").
- Deploy en produccion completo: `/api/health` responde `commit: 9afda65` y los logs muestran `Conectado como Central Dev Resurfaced#5520`.
- Matcher ajustado en `78e3a2d`: se descartan palabras de relleno (`algun/alguna/un/una/unos/unas/dos/tres/cuatro/cinco`) y numeros antes de comparar, y se sumaron roles (scripter, builder, modelador, animador, artista, disenador, musico, compositor, guionista, talento, colaborador, staff). Antes, "busco algun scripter" se escapaba.

## Ruta de deploy (cambio estructural)

La cuenta GitHub `ShadowDark696` esta suspendida: `api.github.com/users/ShadowDark696` da 404 y Render tampoco puede leer ese repo (`invalid or unfetchable`). El codigo vive ahora en un espejo:

- Repo de deploy: `github.com/Shadowdark0721/central-dev` (publico, porque la integracion GitHub de Render en el workspace `tea-d9q0ufugekts73c99m40` solo lee repos publicos de esa cuenta; se verifico creando un static site temporal desde `crest-meet-web` que respondio 201 y se borro con 204).
- Servicio Render `srv-d9qj8a142hec73eeg64g` repuntado al espejo por `PATCH /v1/services/{id}` con `{"repo","branch"}` (200) y deploy disparado por API (`dep-dc94ei8m7kps73fasvg0`, `build_in_progress` -> `live` en ~90s).
- `origin` local apunta al espejo y `main` esta sincronizado con el.
- Se probo pasar el espejo a privado (2026-12-04): `POST /deploys` devuelve `404 not found: https://api.github.com/repositories/1483018374`, sin llegar a construir. Se revirtio a publico y el deploy volvio a `live` (`a6291ec`). Para tenerlo privado falta instalar la GitHub App de Render en `Shadowdark0721` (o reconectar la cuenta en el dashboard de Render).
- El autoDeploy por webhook probablemente NO se dispare en el espejo (la App de GitHub no esta instalada en esa cuenta): el deploy confiable es `POST /v1/services/srv-d9qj8a142hec73eeg64g/deploys` con `RENDER_API_KEY` despues de cada push.

## Archivos

- `packages/db/prisma/schema.prisma` y `schema.postgres.prisma`: `RECRUIT` + 3 campos nullable.
- `packages/db/prisma/migrations*/20261204000000_recruit_filter/migration.sql` (aplicada en prod via Management API de Supabase).
- `apps/bot/src/modules/automod/AutomodService.ts`: `normalizeAutomodContent`/`matchesRecruitPhrase` exportados, `applyRecruit`, rama `RECRUIT` en `onMessage`.
- `apps/bot/src/community.ts` y `apps/api/src/routes/community.ts`: kind y campos nuevos, canal destino obligatorio.
- `apps/web/src/pages/AutoModPage.tsx`: tipo nuevo con `DiscordPicker`.
- `apps/bot/scripts/purgeRecruitMessages.ts`: purga por REST (sin gateway); dry-run por defecto, `--apply`, `--exempt=<id>`, `--only=<ids>`, `--list`, `--guilds`.

## Estado de datos en prod

- Migracion aplicada: enum `AutomodRuleKind` ya tenia `RECRUIT`; se agregaron las 3 columnas.
- Regla sembrada por SQL: `recruitcd0000000000000001`, `RECRUIT`/`DELETE`, `redirectChannelId` = `exemptChannelIds` = `1534738086880088064` (`#colaboraciones`), `responseMessage` "Para buscar equipo usa {channel}."
- `Guild.automodEnabled` = true en `1485419548571336737`.

## Verificacion hecha

- Builds de db/bot/api/web exit 0 y `pnpm db:generate` OK.
- Simulacion funcional contra SQLite descartable: 9/9 PASS.
- Tests permanentes: `apps/bot/test/automod-recruit.test.ts` (22 casos del matcher: 12 mensajes reales del server que deben detectarse, 8 inocentes que no, pattern del dashboard y normalizacion) y `apps/bot/test/automod-recruit-action.test.ts` (4 casos de `applyRecruit` via `onMessage`: borrado, aviso con `<@autor>` y `<#canal destino>`, cero `Warn`, auditoria `AUTOMOD_ACTION`, canal exento intacto, mensaje ajeno intacto y autoborrado del aviso al vencer el TTL). Se corren con `pnpm --filter @central-dev/bot run test:automod` (node:test via tsx): 26/26 PASS. `test/` queda fuera del build porque `tsconfig.json` solo incluye `src/**/*.ts`.
- Produccion: `AUTOMOD_ACTION` en `AuditLog` seguia en 0 filas al momento de revisar porque no hubo mensajes nuevos sospechosos despues del deploy.
- Deploy: estado `live` y `/api/health` con el commit nuevo; bot conectado segun los logs.

## Pendiente

- Prueba real en Discord con un mensaje humano (no de bot) en `#chat`: debe borrarse y salir el aviso con `<#1534738086880088064>`, sin `Warn`. No se puede hacer desde API porque AutoMod ignora mensajes de bots.
- Para volver el espejo a privado: instalar la GitHub App de Render en `Shadowdark0721` (o reconectar la cuenta en el dashboard). Sin eso Render devuelve `404 not found` al crear el deploy.
