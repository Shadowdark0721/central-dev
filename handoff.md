# Handoff — Central Dev

## Objetivo

Nueva categoria de tickets "Postulacion a staff": el usuario abre ticket, el bot le manda un formulario (1 modal, hasta 5 preguntas configurables), publica las respuestas tal cual en el canal, y el staff aprueba/rechaza desde el dashboard o `/postulacion`. Un paso "anunciar" asigna rol + DM con imagen + anuncio con @everyone en el canal de anuncios; un paso "terminar" manda DM con imagen a los rechazados. Todo configurable desde el dashboard.

## Estado actual

### Funciona
- Schema + migracion SQLite (y espejo postgres) aplicada: `Application`, `ApplicationStatus`, `isApplication`, Guild con `announcementChannelId`/`applicationRoleId`/`applicationQuestions`/imagenes, `ApplicationReviewRole`/`ApplicationAnnounceRole`.
- Bot: `ApplicationService` (start/onStart/onSubmit/decide/announce/terminate), `TicketService.open` detecta `isApplication` y muestra boton "Comenzar formulario", eventos de boton `application-start:*` y modal `application-form:*`, comando `/postulacion` con permisos por rol.
- Embeds de respuestas respetan limites de Discord: fields de 1024 chars, max 25 por embed y tope de 6000 chars totales por embed (parte en varios embeds).
- API: `applications.ts` (listar/detalle/decide/announce/terminate, 503 si el bot esta offline), config de guild extendida con los nuevos campos y roles.
- Dashboard: `PostulacionesPage` con tabs Configuracion (canal/rol/roles/imagenes/editor de preguntas) y Postulaciones (filtro, aprobar/rechazar, anunciar/terminar).
- Sim local `76/76 PASS` (incluye flujo completo de postulacion, respuestas gigantes >6000 chars y envio doble rechazado). Builds de los 5 paquetes OK.

### Sin publicar
- Ultimo commit local `0032393` (embeds por limite 6000 + decide atomico) sin push. Fase 5 en bot de tests NO ejecutada aun: no desplegar a Render, no migrar Supabase.

## Archivos en vuelo
- `packages/db/prisma/schema.prisma` + `schema.postgres.prisma` + migraciones `20260806215918_postulaciones_staff`
- `packages/shared/src/application.ts`, `types.ts`, `validators.ts`
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/bot/src/commands/application.ts`, `apps/bot/src/events/index.ts`, `apps/bot/src/services.ts`, `apps/bot/src/applications.ts`
- `apps/api/src/routes/applications.ts`, `apps/api/src/routes/guilds.ts`, `apps/api/src/routes/index.ts`
- `apps/web/src/pages/PostulacionesPage.tsx`, `apps/web/src/App.tsx`, `apps/web/src/components/DashboardLayout.tsx`, `apps/web/src/lib/api-client.ts`
- `apps/bot/scripts/simulateFlow.ts`

## Cambios de sesion
- Implementacion completa de las 4 fases del plan `postulaciones_staff_995ab2dd.plan.md`.
- Sim extendido con flujo de postulaciones (antes 50/50, ahora 76/76).

## Intentos fallidos
- Bot importaba `@prisma/client` directo -> no esta en deps; se exporta `Prisma` desde `@central-dev/db`.
- `applicationQuestions: null` rechazado por Prisma Json -> se convierte a `Prisma.DbNull` en el PUT de config.
- Embeds de respuestas solo partian por 25 fields -> Discord rechaza >6000 chars por embed; ahora parte por chars acumulados.

## Siguiente paso
Correr la fase 5 en el bot de tests: `.env.test` con `DISCORD_*` apuntando a TEST creds + SQLite dev, levantar el bot standalone, y pasar el checklist del plan (razon isApplication, modal, respuestas tal cual, aprobar/rechazar, anunciar, terminar, reintentos). Al pasar, push + migrar Supabase + deploy a Render.

## Nota de sesion (diagnostico resuelto, no es bug)
- Misterio "setup ejecutado pero no veo canales": el setup SI funciono (canales TICKETS/abrir-ticket/transcripciones + mensaje panel + 5 razones creados a las 22:18 en el guild 1485419548571336737, IDs en DB y snowflakes lo confirman).
- El bot de Render ("Central Dev Resurfaced#5520") fue expulsado de ese guild entre 22:18 y 22:32 por un bot de seguridad del propio servidor. Por eso `GET /resources` empezo a dar 503 (bot no encuentra el guild). El usuario lo re-invito; al volver el bot todo deberia funcionar. Si el panel no responde, re-ejecutar setup (es idempotente, reusa canales por nombre).
