# Handoff — Central Dev

## Objetivo

Formulario completo de postulacion a moderador (16 preguntas, multi-modal de a 5) solo en el entorno de tests / SQLite local. Sin push a Render/prod.

## Estado actual

### Hecho local (NO pusheado a origin/main)
- Multi-page modals: `application-form:ticketId:page` + boton `application-continue`.
- Limite de preguntas 5 -> 20 (shared, validators, dashboard).
- `DEFAULT_MODERATOR_APPLICATION_QUESTIONS` (16 preguntas del texto pedido).
- Seed local SQLite: guild `1534393063961788476`, 16 preguntas, razon de postulacion marcada `isApplication`.

### Prod
- Sin cambios en GitHub/Render. Supabase de prod no tocado.

## Como probar en tests
1. Arrancar bot local con credenciales TEST (`DISCORD_TOKEN`/`CLIENT_ID` = TEST_*).
2. Abrir ticket de "Postulacion a staff".
3. Completar las 4 partes del formulario.

## Archivos en vuelo
- `packages/shared/src/defaults.ts`, `application.ts`, `validators.ts`
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/bot/src/events/index.ts`
- `apps/web/src/pages/PostulacionesPage.tsx`
- `apps/bot/scripts/seedTestModApplication.ts`

## Siguiente paso
Usuario prueba en bot de tests. Cuando diga ok, push a main/prod.
