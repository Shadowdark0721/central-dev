# Handoff

## Objetivo
Tarjeta CARD de bienvenida salia negra solo con avatar; el panel CSS mentia; Discord mandaba texto plano aparte.

## Que se hizo
- Root cause: `CardRenderer` hacia `clip()` del avatar y `restore()` SIN `save()` → el clip circular se quedaba y el texto (fuera del circulo) no se veia.
- `MessageStyleBuilder` estilo CARD ya no adjunta `welcomeServerMessage` como content (solo PNG).
- `sendPreview`: si hay files/embeds y no content, solo manda `[PRUEBA]`.
- Fuentes: `loadSystemFonts` + registro Arial/DejaVu para Linux/Windows.
- Label del editor: "Preview aproximado (CSS, no es el PNG real)".
- Sim bienvenidas 13/13; PNG local de prueba mostro WELCOME + @user.

## Estado actual
- Fix en working tree, pendiente commit+push.

## No probado
- Enviar prueba real en Discord prod tras deploy (usuario debe confirmar).

## Archivos en vuelo
- `apps/bot/src/modules/welcome/CardRenderer.ts`
- `apps/bot/src/modules/welcome/MessageStyleBuilder.ts`
- `apps/bot/src/messages.ts`
- `apps/bot/scripts/simulateFlow.ts`
- `apps/web/src/components/CardStyleEditor.tsx`

## Siguiente paso
- Commit+push con mensaje de intento (sin declarar victoria).
- Usuario reintenta Enviar prueba y confirma si la PNG trae WELCOME/@user y si ya no va el texto plano largo.
