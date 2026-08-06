# Handoff

## Objetivo
Subir a produccion el formulario largo de postulacion a staff y sembrar datos en Supabase.

## Estado
- Pusheado a `main`: `c85ed61` (form multi-pagina) + `3681b37` (handoff).
- Render deploy `dep-d9qhparbc2fs739shr80` en build (commit 3681b37).
- Supabase seed OK: Guild `1534393063961788476` con 16 `applicationQuestions`; reason `staffapp0001` "Postulacion a staff" `isApplication=true`.
- Codigo de prod usa paginado de modales (max 5 campos por pagina).

## Archivos en vuelo
Ninguno critico. Untracked locales: `apps/bot/scripts/.tmp_*`, `tmp_alter_channel_style.mjs` (no commitear).

## Intentos fallidos
- INSERT TicketReason sin `updatedAt` fallo NOT NULL; reintento con timestamps OK.

## Siguiente paso
Esperar Render live; en Discord (bot prod) republicar panel si no aparece "Postulacion a staff"; probar flujo completo del form.
