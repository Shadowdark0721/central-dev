# Handoff

## Objetivo
Reemplazar el formulario de postulacion a staff por uno nuevo de "Staff de Soporte" con 24 preguntas organizadas en 6 secciones mas declaracion, y guardar el formulario anterior como plantilla de respaldo.

## Estado actual
### Hecho
- Creada plantilla de respaldo en `packages/shared/src/templates/application-template-mod.ts` con el formulario original (16 preguntas).
- `STAFF_MODERATOR_APPLICATION_FORM` (texto que se publica en el canal de Discord) reemplazado con el nuevo formato "CENTRAL DEV / POSTULACION --- STAFF DE SOPORTE" con las 6 secciones.
- `DEFAULT_MODERATOR_APPLICATION_QUESTIONS` (preguntas estructuradas del dashboard) reemplazado con 24 preguntas nuevas numeradas por seccion.
- Limite de preguntas en `PostulacionesPage.tsx` subido de 20 a 30 para acomodar el nuevo formulario.
- Descripcion de "Postulacion a staff" en `DEFAULT_TICKET_REASONS` actualizada a "Staff de Soporte".
- Seed script `seedTestModApplication.ts` actualizado con la nueva descripcion.
- Commit `0bf75f3` pusheado a `main`.

### Pendiente
- El usuario debe ir al dashboard (Postulaciones > Configuracion) y hacer clic en "Guardar configuracion" para que las nuevas preguntas se persistan en la DB de produccion (el default solo aplica a guilds nuevos o al hacer seed).
- Desplegar en Render (el push a main deberia activar deploy automatico).

## Archivos modificados
- `packages/shared/src/defaults.ts` -- formulario nuevo + plantilla importada
- `packages/shared/src/templates/application-template-mod.ts` -- plantilla de respaldo (nuevo)
- `apps/web/src/pages/PostulacionesPage.tsx` -- limite de preguntas 20 -> 30
- `apps/bot/scripts/seedTestModApplication.ts` -- descripcion actualizada

## Intentos fallidos
- MCP codebase-memory no pudo indexar el proyecto (error de pipeline).

## Siguiente paso
- Confirmar deploy en Render y verificar que el dashboard muestra el nuevo formulario.
