# Handoff

## Objetivo

Asistente IA del servidor Central Dev: responde en el chat con identidad verificada, resumenes extensos de tickets, datos del servidor y stickers; clasifica posts de foro; frena jailbreaks; ejecuta moderacion solo a quien tenga permiso real; controla que los posts de `comisiones` digan cuanto pagan. Gemini responde y Cloudflare clasifica, con Cloudflare como respaldo del chat.

## Estado actual

- Deploy vivo: commit `d5048ff`, health ok tras el deploy.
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

## Fase entregada: staff reconocido en foros (2026-10-27)

- **Sintoma reportado**: un miembro con rol `Moderación` no podia eliminar posts inadecuados; `Dirección de Comunidad` (rol mas alto del staff, debajo de yeicxb y shadowdark825) tampoco podia usar los comandos de foro.
- **Causa 1 (codigo)**: `/foro-aviso`, `/foro-revisar` y todo `ForumDeleteWarningService` (iniciar, escalar, cancelar) pedian `canAccessDashboardWrites`, que solo acepta al creador o a quien tenga `DashboardAccess` FULL. Un rol de staff no entraba nunca.
- **Causa 2 (Discord)**: el rol `Moderación` (`1534737664283250738`) no tenia `ManageThreads` en los foros, asi que Discord tampoco lo dejaba borrar el post a mano.
- **Arreglo de codigo**:
  - `apps/bot/src/util/admin.ts`: nuevo `canModerateForums(member)` = dashboard FULL, o `ManageThreads`, o `isGuildAdmin` (que ya cubre `AdminRole` de la DB y `ManageGuild`/`Administrator`).
  - `foroAviso.ts`, `foroRevisar.ts` y `ForumDeleteWarningService.ts` usan ese guard y los mensajes de error dicen "staff del servidor".
  - Los dos comandos pasaron de `setDefaultMemberPermissions(0n)` a `ManageMessages` (8192), asi el staff los ve en el selector en vez de quedar ocultos para todo el que no sea administrador.
- **Arreglo de permisos en Discord**: se agrego `ManageThreads` al rol `Moderación` en comisiones, portafolio, proyectos, marketplace, ayuda, tutoriales, recursos y promo-juegos (PUT de permission overwrite, allow paso de `34951146496` a `52131015680` en comisiones).
- **Verificado**: typecheck limpio; los comandos registrados en el guild muestran `default_member_permissions=8192`; el overwrite de `comisiones` confirma `ManageThreads=true`.
- **NO probado en Discord**: nadie ejecuto todavia `/foro-aviso` con un rol de staff, ni borro un post a mano.
- **Fuera de alcance a proposito**: `purge`, `warn-remove`, monitores y ghost pings siguen pidiendo acceso al dashboard. Si el staff tambien debe usarlos, se cambia el guard ahi.

## Fase entregada: la IA reconoce los roles de staff (2026-10-27)

- **Sintoma reportado**: la IA del bot decia que `Dirección de Comunidad` y `Moderación` no son staff. La identidad ya marcaba `Staff del servidor: si` para el autor, pero el prompt nunca decia que roles cuentan como staff, y el contexto del servidor no listaba roles: el modelo no tenia con que responder.
- **Arreglo**: `resolveIdentity` ahora arma `staffRoles` con los roles configurados en `AdminRole`/`StaffRole`/`CloseRole` de la DB, ordenados por posicion. Se descartan los que estan por encima del rol de `StaffRole` mas alto, porque esos son roles de dueños (hoy `Argo` y `Argo 2`).
- `identityPrompt` agrega dos lineas: la lista de roles que cuentan como staff, de mayor a menor rango, y la regla de que esos roles son staff de verdad aunque no tengan dashboard.
- Lista que sale hoy en prod: `Dirección de Comunidad, Scam Investigator, Moderación, Soporte, Mod en pruebas`.
- **Verificado**: typecheck limpio. **NO probado en Discord**: falta preguntarle al bot quien es staff o si reconoce esos roles.

## Fase entregada: comisiones sin monto (2026-10-27)

- **Sintoma reportado**: un post en `comisiones` ("busco a alguien que me ayude a reparar aviones", con etiqueta Robux pero sin monto) quedaba intacto.
- **Regla**: en `comisiones` el post debe declarar monto y moneda (Robux, USD o porcentaje).
  - `pago=sin_monto` -> aviso `PAYMENT` de 1 hora etiquetando al autor. Se cancela solo si el autor responde con un precio razonable (`onPosterMessage` re-clasifica el hilo).
  - `pago=gratis` o `precio_justo=no` -> aviso `DODGE` de 5 minutos con "esto va en ayuda, con pago opcional".
  - `precio_justo=si` -> no hace nada.
- **Referencia de precios en el prompt**: modelar o reparar modelos complejos, sistemas o mapas ronda miles de Robux; un script chico ronda cientos. 200 Robux por reparar aviones complejos es miseria. Si duda, `dudoso` y no borra.
- **Etiquetas del foro**: el bot NO las toca (decision del dueño).
- **Cambios de codigo**:
  - `apps/bot/src/modules/ai/ForumRubrics.ts`: regla de `comisiones` y de `ayuda` + `buildClassifierPayload`.
  - `apps/bot/src/modules/ai/AiAssistantService.ts:385` (`classifyPost`): JSON con `pago` y `precio_justo`, `maxTokens` 200.
  - `apps/bot/src/modules/ai/ForumClassifierService.ts`: `handlePayment`, `onPosterMessage`, `readPost`.
  - `apps/bot/src/modules/moderation/ForumDeleteWarningService.ts`: columna `kind` (FORUM/PAYMENT/DODGE), textos por tipo, `activePaymentWarning`, `cancelByPoster`, `escalateToDodge`.
  - `apps/bot/src/events/index.ts:571`: hook de `onPosterMessage` en MessageCreate.
  - Schema Prisma (SQLite y Postgres) + migracion `20261027000000_forum_warning_kind` + `scripts/apply-forum-warning-kind-prod.mjs` (aplicado en Supabase).
- **Verificacion**: `apps/bot/scripts/checkPaymentClassifier.ts` con el clasificador real de Cloudflare, 4/4 PASS.

## Fase entregada: backup completo del guild (2026-10-27)

- Backup `cmvqyvjzh000pen1z58w6nd70`, label `Completo 2026-10-27 v3`, visible en el dashboard (Backups): 77 roles, 73 canales, 132 emojis, 56 stickers, 4134 mensajes de 196 hilos de foro (activos y archivados), 276 assets (~81 MB) y 1,64 MB de estructura.
- Snapshot de estructura en disco (sin DB): `C:\Central Dev\backups\guild-1485419548571336737-*.json`, regenerable con `node scripts/backup-guild.mjs`. La carpeta `/backups/` esta en `.gitignore` anclada a la raiz (ojo: `backups/` sin barra inicial ignoraba `apps/bot/src/modules/backups`).
- `BackupService`: los foros incluyen hilos archivados y todos los mensajes del hilo. Topes: 5 MB por archivo y 60 MB de adjuntos.
- `createMany` de cientos de assets fallaba: ahora van en tandas de 40.
- `POST /api/guilds/:id/backups` cortaba a los 120 s por el proxy de Render: ahora responde 202 y captura en segundo plano.

## Pendiente / siguiente paso

- Probar en Discord que un miembro con `Moderación` (por ejemplo cerditocr, `723298415701786676`) ya ve y ejecuta `/foro-aviso` y `/foro-revisar`, y que puede borrar un post de foro a mano.
- Post "SCRIPTER" (`1564512153560555623`): aviso activo, mensaje `1564681545128607786`, fila `manual-panchocho-1` (kind PAYMENT, 3600 s). El mensaje se mando por REST, sin boton de cancelar: se cancela con `/foro-aviso cancelar`.
- Los posts viejos de `comisiones` no se re-evaluan solos: `/foro-revisar` post por post o `apps/bot/scripts/auditForums.ts`.
- `AI_FORUM_AUTODELETE=true` en Render es el interruptor de todo el flujo de comisiones.

## Otras fases ya cerradas

- Foros fuera de lugar: aviso + borrado a 30 min, cancelable por staff.
- Anti-ping apagado por `ANTI_PING_ENABLED=false` en `render.yaml`.
- Categoria STAFF de prod ordenada (`anuncios-staff`, `staff`, `logs`, `logs-de-reporte`, `alto-mando`).
- Reputacion, feed comunitario, economia, retencion y asistente IA: ver `memory.md`.
