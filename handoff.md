# Handoff

## Objetivo
Fix anunciar (quien paso + rol no bloquea DM), convertir ticket a postulacion, anti-duplicados.

## Estado
- Listo para commit/push.
- `announce`: claim atomico, rol en try aparte, reset si falla aviso, embed lista `<@id>`.
- `terminate`: mismo claim atomico + reset si falla envio.
- `/postulacion convertir` + Apps `Convertir a postulacion` (roles de review).
- Typecheck bot OK.

## Archivos en vuelo
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/bot/src/commands/application.ts`
- `apps/bot/src/commandPermissions.ts`

## Intentos fallidos
Ninguno.

## Siguiente paso
Commit + push a main. Tras deploy: bot role encima del rol staff; Save Postulaciones si hace falta sync de comandos.
