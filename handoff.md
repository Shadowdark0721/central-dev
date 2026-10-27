# Handoff

## Objetivo

Asistente IA del servidor Central Dev: responde en el chat con identidad verificada, resumenes extensos de tickets, datos del servidor y stickers; clasifica posts de foro; frena jailbreaks; ejecuta moderacion solo a quien tenga permiso real; y desde 2026-10-27 controla que los posts de `comisiones` digan cuanto pagan. Gemini responde y Cloudflare clasifica, con Cloudflare como respaldo del chat.

## Estado actual

- Deploy vivo: commit `dc74699`, deploy `dep-dbgciiprholc73fit0h0`, health `{"status":"ok","commit":"dc74699"}`.
- Bot prod: `Central Dev Resurfaced` (`1534781480939688138`). Test: `Central Dev Test` (`1534792803966648320`).
- Guild prod: `1485419548571336737`.

## Identidades (no mezclar)

| Quien | ID | Que puede |
|---|---|---|
| shadowdark825 (creador) | `1451323308871254138` | Todo: moderar, delegar permisos, resumenes, datos, dar ordenes |
| yeicxb (dueño del servidor) | `723669307128807484` | Se lo reconoce y se lo puede nombrar, nunca etiquetar |

- `SERVER_OWNER_ID` en `IdentityContext.ts` (env `SERVER_OWNER_DISCORD_ID` si hace falta cambiarlo).
- `sanitizeOutgoing` convierte su mencion y su ID a `yeicxb`.
- `stripNicknames` borra `jefe`/`jefa` como vocativo cuando el autor no es creador ni dueño.

## Fase entregada: comisiones sin monto (2026-10-27)

- **Sintoma reportado**: un post en `comisiones` ("busco a alguien que me ayude a reparar aviones", con etiqueta Robux pero sin monto) quedaba intacto. El clasificador solo comparaba foro correcto/equivocado y la unica accion era el aviso de borrado por foro incorrecto.
- **Regla nueva**: en `comisiones` el post debe declarar monto y moneda (Robux, USD o porcentaje).
  - `pago=sin_monto` -> aviso `PAYMENT` de 1 hora etiquetando al autor. Se cancela solo si el autor responde con un precio razonable (`onPosterMessage` re-clasifica el hilo).
  - `pago=gratis` o `precio_justo=no` -> aviso `DODGE` de 5 minutos con "esto va en ayuda, con pago opcional".
  - `precio_justo=si` -> no hace nada.
- **Referencia de precios en el prompt**: modelar o reparar modelos complejos, sistemas o mapas ronda miles de Robux; un script chico ronda cientos. 200 Robux por reparar aviones complejos es miseria. Si duda, `dudoso` y no borra.
- **Etiquetas del foro**: el bot NO las toca (decision del dueño). Solo menciona al autor.
- **Cambios de codigo**:
  - `apps/bot/src/modules/ai/ForumRubrics.ts`: regla de `comisiones` y de `ayuda` + `buildClassifierPayload` exportado para reusar en pruebas.
  - `apps/bot/src/modules/ai/AiAssistantService.ts:385` (`classifyPost`): JSON con `pago` y `precio_justo`, `maxTokens` 200.
  - `apps/bot/src/modules/ai/ForumClassifierService.ts`: `handlePayment`, `onPosterMessage` (cooldown 20 s, max 8 revisiones por aviso), `readPost`.
  - `apps/bot/src/modules/moderation/ForumDeleteWarningService.ts`: columna `kind` (FORUM/PAYMENT/DODGE), textos propios por tipo, `activePaymentWarning`, `cancelByPoster`, `escalateToDodge`.
  - `apps/bot/src/events/index.ts:571`: hook de `onPosterMessage` en MessageCreate.
  - Schema Prisma (SQLite y Postgres) + migracion `20261027000000_forum_warning_kind` + `scripts/apply-forum-warning-kind-prod.mjs` (ya aplicado en Supabase, columna verificada con default `'FORUM'`).
- **Verificacion**: `apps/bot/scripts/checkPaymentClassifier.ts` con el clasificador real de Cloudflare, 4/4 PASS (reparar aviones -> `sin_monto`; 200 Robux por 20 aviones -> `fuera/ayuda` + `justo=no`; 15000 Robux -> `correcto` + `justo=si`; scripter gratis -> `fuera/ayuda` + `gratis`). Typecheck limpio.
- **NO probado en Discord real**: falta publicar un post de prueba en `comisiones` y ver el aviso, la cancelacion por respuesta y el borrado por miseria.

## Pendiente / siguiente paso

- Post "SCRIPTER" (`1564512153560555623`, autor `1203469974551928893`) ya tiene aviso activo: mensaje `1564681545128607786` y fila `manual-panchocho-1` (kind PAYMENT, 3600 s, expira 2026-10-27 17:45:44 UTC). El mensaje se mando por REST (MCP), no por `startSystemWarning`, asi que no tiene boton de cancelar: se cancela con `/foro-aviso cancelar`. Si el autor responde, `onPosterMessage` lo re-clasifica normal.
- Probar el flujo nuevo desde Discord: `/foro-revisar post:<hilo>` (ya registrado en el guild) para posts viejos, y un post nuevo sin monto para ver el embed completo con boton.
- Los posts viejos de `comisiones` no se re-evaluan solos: el clasificador corre en `ThreadCreate`. Para el historico, `/foro-revisar` post por post o `apps/bot/scripts/auditForums.ts`.
- `AI_FORUM_AUTODELETE=true` en Render es el interruptor de todo este flujo (sin el, solo loguea).

## Otras fases ya cerradas

- Foros fuera de lugar: aviso + borrado a 30 min, cancelable por staff con acceso al dashboard.
- Anti-ping apagado por `ANTI_PING_ENABLED=false` en `render.yaml`.
- Categoria STAFF de prod ordenada (`anuncios-staff`, `staff`, `logs`, `logs-de-reporte`, `alto-mando`).
- Reputacion, feed comunitario, economia, retencion y asistente IA: ver `memory.md`.
