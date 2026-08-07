# Handoff

## Objetivo
Comando Cancelar decision (deshacer aprobar/rechazar) + explicar/mitigar 503 del dashboard.

## Estado
- Nuevo: `/postulacion cancelar-decision` + Apps `Cancelar decision` (junto a Aprobar/Rechazar). `undoDecisionByChannel` vuelve a PENDING, limpia decided*, announced/notified; si estaba anunciado intenta quitar el rol.
- Cupo Discord: quite Apps Message de Añadir/Quitar al ticket (siguen en Apps sobre usuario). Message Apps de postulacion: Aprobar, Rechazar, Cancelar decision, Recibida, Convertir (5/5).
- 503 en config/autorole/css/favicon: el servicio entero cae durante redeploy en Render (no es bug de esas rutas). El push del handoff anterior disparo un deploy. Health vuelve a 200 cuando el deploy esta `live`.
- Pendiente: commit+push de este cambio y esperar deploy live.

## Archivos en vuelo
- `apps/bot/src/modules/applications/ApplicationService.ts`
- `apps/bot/src/commands/application.ts`
- `apps/bot/src/commands/ticket.ts`
- `memory.md`, `handoff.md`
- Untracked: `apps/bot/scripts/.tmp_patch_convert_menu.mjs`, `apps/bot/scripts/.tmp_seed_images.mjs`

## Intentos fallidos
Ninguno.

## Siguiente paso
Push main; tras live probar Cancelar decision en un ticket ya aprobado/rechazado. Dashboard: recargar cuando health de 200 (no durante build).
