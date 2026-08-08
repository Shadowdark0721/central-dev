# Handoff

## Objetivo
Fix de soporte urgente del usuario: al abrir un ticket de "Postulacion a staff" el bot NUNCA enviaba el formulario (incidente con Emma, ticket abierto 04:46 UTC 2026-08-08 sin formulario). Confirmado y corregido.

## Diagnostico (forense en prod)
- El formulario se envia en `ApplicationService.start` (texto `STAFF_MODERATOR_APPLICATION_FORM`), pero SOLO si `reason.isApplication === true` en `TicketService.open`.
- Evidencia DB prod (Supabase, vía Management API): la Application de Emma se creo 25 min despues del ticket (04:46 -> 05:11, via `/postulacion convertir`), probando que al abrir el flag estaba en false. El ticket de prueba del owner (04:53) SI creo Application al abrir: el flag volvio a true entre medio.
- La razon prod `staffappmain01` HOY tiene `isApplication=true`, `enabled=true`; el guild `1485419548571336737` tiene `applicationsOpen=true` y preguntas de postulacion configuradas. El codigo live en el incidente (`5902ee5`, build fallaron 02:10-03:40 y re-deploy manual a las 18:41) YA tenia el branch de postulacion correcto.
- Conclusion: fallo de DATOS (flag apagado al momento de abrir) -> ticket abria normal pero saltaba en silencio Application + formulario. El flag se puede caer al recrear/editar razones desde el dashboard (crear razon no setea isApplication).

## Fix aplicado (para que no vuelva a fallar en silencio)
- `apps/bot/src/modules/tickets/TicketService.ts` (`open`): `isAppReason = reason.isApplication || /postulaci/i.test(reason.label)`; se usa para el gate de `applicationsOpen` y para crear Application + enviar formulario. Asi, aunque el flag este apagado, una razon con label de postulacion igual envia el formulario. El bloque de postulacion va en try/catch con `logger.error` (si falla el upsert o el send, el ticket abre con controles y reply, y el error queda visible en logs, no silencioso).
- `apps/api/src/routes/reasons.ts` (POST create): si el label matchea `/postulaci/i` y no se pasa `isApplication`, se fuerza `true`.
- `apps/bot/src/modules/setup/SetupService.ts` (seed): mismo criterio de label para `isApplication`.
- `apps/bot/scripts/simulateFlow.ts`: 3 checks nuevos que reproducen el incidente (razon con label de postulacion y `isApplication=false` -> formulario enviado + Application creada).

## Estado actual
- `pnpm -r build` OK en los 5 paquetes.
- `pnpm sim` completo: **174 PASS / 0 FAIL** (antes 171; +3 checks de postulacion sin flag).
- Datos prod ya correctos (razon con isApplication=true). El fix hace el sistema a prueba de ese fallo.

## No probado
- En vivo contra Discord real (requiere bot online). El fix ya desplegado en Render se valida abriendo un ticket de "Postulacion a staff" y viendo el formulario en el canal.

## Archivos en vuelo
- Cambios de este fix SIN commitear (ver git status). Pendiente commit+push de la fase.

## Siguiente paso
- Commit+push del fix (regla git-phase-commits). Cuando el usuario mande la 2da cosa, aplicarla.
