# Handoff — Central Dev

## Objetivo

Setup idempotente: si existen `#abrir-ticket` / `#transcripciones` por nombre, los mueve a TICKETS y reaplica permisos; si no, los crea. Boton "Ejecutar setup" en dashboard.

## Estado actual

### Publicado (en push)
- Setup reusa/mueve/crea + reporta acciones en toast y `/setup`.
- Botones "Ejecutar setup" en Home y Configuracion.

## Archivos
- `apps/bot/src/modules/setup/SetupService.ts`
- `apps/bot/src/commands/setup.ts`
- `apps/web/src/pages/ConfigPage.tsx`
- `apps/web/src/pages/HomePage.tsx`

## Siguiente paso
Tras Render live: pulsar **Ejecutar setup** y verificar que ambos canales quedan bajo TICKETS.
