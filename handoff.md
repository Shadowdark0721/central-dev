# Handoff

## Objetivo
Subir a produccion el formulario largo de postulacion a staff (multi-pagina) y sembrar preguntas en Supabase.

## Estado
- Commit local `c85ed61` ahead de origin/main: formulario multi-pagina, limite 20, defaults mod.
- Push a main + seed prod en curso.
- No incluir scripts tmp ni `.tmp_*`.

## Archivos en vuelo
- `packages/shared/src/defaults.ts`, `application.ts`, `validators.ts`
- `apps/bot/src/modules/applications/ApplicationService.ts`, `events/index.ts`
- `apps/web/src/pages/PostulacionesPage.tsx`
- `apps/bot/scripts/seedTestModApplication.ts`

## Intentos fallidos
- Ninguno aun en este push.

## Siguiente paso
Push origin/main, seed `applicationQuestions` en Supabase para el guild de prod, confirmar deploy Render.
