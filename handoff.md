# Handoff

## Objetivo
Reemplazar el formulario de postulacion a staff por uno nuevo de "Staff de Soporte" con 24 preguntas organizadas en 6 secciones mas declaracion, y guardar el formulario anterior como plantilla de respaldo.

## Estado actual
### Hecho
- Creada plantilla de respaldo en `packages/shared/src/templates/application-template-mod.ts` con el formulario original (16 preguntas).
- `STAFF_MODERATOR_APPLICATION_FORM` y `DEFAULT_MODERATOR_APPLICATION_QUESTIONS` actualizados con las 24 preguntas organizadas en 6 secciones.
- Limite de preguntas subido a 30 en `PostulacionesPage.tsx`, `packages/shared/src/application.ts` (`normalizeApplicationQuestions`) y `packages/shared/src/validators.ts` (esquema Zod).
- BD de produccion actualizada directamente con el script para guardar el JSON de las 24 preguntas limpiamente.
- Arreglado el error de compilación con discord-api-types (`GuildBoost` vs `UserPremiumGuildSubscription`) y dependencia en `apps/bot`.
- `pnpm build` compila al 100% todos los paquetes (`packages/db`, `packages/shared`, `apps/bot`, `apps/web`, `apps/api`).
- Cambios pusheados a `main` en commit `87ebcd3`.

### Siguiente paso
- Esperar que Render complete el deploy del commit `87ebcd3` y recargar el dashboard.
