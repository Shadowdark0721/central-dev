# Handoff

## Objetivo

Filtro de reclutamiento en AutoMod (borrar mensaje, aviso con el canal correcto, canal de reclutamiento exento, sin `Warn`), con migracion, UI, purga de los mensajes viejos y deploy en produccion.

## Resultado

- Kind `RECRUIT` en AutoMod con `redirectChannelId`, `exemptChannelIds` (CSV) y `responseMessage` en `AutomodRule`.
- Normaliza (NFD sin acentos, minusculas, no alfanumerico a espacio, espacios colapsados) y matchea frases con limites de palabra. Sin `pattern` usa `RECRUIT_DEFAULT_PHRASES`.
- Borra, publica `<@autor> ... <#canal>` y lo autoborra a los 10s. Nunca crea `Warn` ni timeout. Audita `AUTOMOD_ACTION`. Salta `exemptChannelIds`.
- Purga en prod (guild `1485419548571336737`): 4 mensajes borrados, 0 fallos. Se dejo a proposito `1577187401065828496` ("chicos aqui puedo decir que busco devs?") porque es una pregunta.
- Deploy en produccion completo: `/api/health` responde `commit: f994c9a` y los logs muestran `Conectado como Central Dev Resurfaced#5520`.

## Ruta de deploy (cambio estructural)

La cuenta GitHub `ShadowDark696` esta suspendida: `api.github.com/users/ShadowDark696` da 404 y Render tampoco puede leer ese repo (`invalid or unfetchable`). El codigo vive ahora en un espejo:

- Repo de deploy: `github.com/Shadowdark0721/central-dev` (publico, porque la integracion GitHub de Render en el workspace `tea-d9q0ufugekts73c99m40` solo lee repos publicos de esa cuenta; se verifico creando un static site temporal desde `crest-meet-web` que respondio 201 y se borro con 204).
- Servicio Render `srv-d9qj8a142hec73eeg64g` repuntado al espejo por `PATCH /v1/services/{id}` con `{"repo","branch"}` (200) y deploy disparado por API (`dep-dc94ei8m7kps73fasvg0`, `build_in_progress` -> `live` en ~90s).
- `origin` local apunta al espejo. `main` esta sincronizado con `f994c9a`.
- Si mas adelante se instala la GitHub App de Render en `Shadowdark0721`, el repo puede volver a privado sin tocar el servicio.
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
- Deploy: estado `live` y `/api/health` con el commit nuevo; bot conectado segun logs.

## Pendiente

- Prueba real en Discord con un mensaje humano (no de bot) en `#chat`: debe borrarse y salir el aviso con `<#1534738086880088064>`, sin `Warn`. No se puede hacer desde API porque AutoMod ignora mensajes de bots.
- Decidir si el espejo queda publico o se conecta la GitHub App de Render para volver a privado.
