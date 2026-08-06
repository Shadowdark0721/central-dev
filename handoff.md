# Handoff

## Objetivo
Postulacion staff: formulario en texto + mention; Otro al final del panel.

## Estado
- En `main` / Render **live** (`7a3a253`): al abrir ticket de postulacion el bot etiqueta al opener y pega `STAFF_MODERATOR_APPLICATION_FORM` (sin modal).
- Controles claim/close tambien se envian en tickets de postulacion.
- Supabase: orden Soporte..Verificacion, Postulacion (4), Otro (5).
- Hay que **sincronizar el panel** en el dashboard para que Discord muestre el orden nuevo.

## Archivos en vuelo
Ninguno.

## Intentos fallidos
Ninguno.

## Siguiente paso
Sync panel desde dashboard; probar abrir "Postulacion a staff" en prod.
