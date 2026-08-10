# Handoff

## Objetivo
Reemplazar el Preview CSS maqueta por PNG real del mismo CardRenderer que Discord.

## Que se hizo
- `renderCardPreview` en `apps/bot/src/messages.ts`
- `POST /api/guilds/:guildId/messages/card-preview` → `{ dataUrl }`
- `CardStyleEditor` usa `CardPngPreview` (debounce 350ms, mismo motor canvas)
- Typecheck bot/api/web OK

## Estado actual
- Listo para commit+push. Usuario aun no confirmo en UI/Discord.

## No probado
- Preview en dashboard prod tras deploy
- Que el PNG del panel coincida pixel a pixel con el de Enviar prueba (deberia: mismo renderer)

## Archivos en vuelo
- `apps/bot/src/messages.ts`
- `apps/bot/src/modules/welcome/CardRenderer.ts` (cast loadSystemFonts)
- `apps/api/src/routes/messagePreview.ts`
- `apps/web/src/components/CardStyleEditor.tsx`
- `apps/web/src/lib/api-client.ts`
- `handoff.md`

## Siguiente paso
- Commit+push con mensaje de intento. Usuario hard-refresh y mira si el preview del panel es PNG real.
