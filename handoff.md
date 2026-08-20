# Handoff

## Objetivo
Avatar de bienvenida/despedida mas grande, y canales separados para bienvenida / boost / despedida.

## Estado actual
### Hecho
- Prod canales (guild `1485419548571336737`):
  - welcome `1536240375604318208` (`bienvenidos`)
  - boost `1536240742425690122` (`boosteos`)
  - goodbye `1536240778236530728` (`despedida`)
- Card defaults: avatar 280, canvas 1024x560; renderer permite hasta ~42% del ancho.
- CARD vuelve a mandar PNG como adjunto (sin wrap en embed) para que Discord lo muestre mas grande.
- `welcomeCardJson` / `goodbyeCardJson` en prod actualizados al avatar grande.

### No funciona
- Nada confirmado por el usuario.

### Sin probar
- Join/leave/boost reales en Discord tras el deploy de este commit.

## Archivos en vuelo
- `apps/bot/src/modules/welcome/CardRenderer.ts`
- `apps/bot/src/modules/welcome/MessageStyleBuilder.ts`
- `packages/shared/src/messageStyle.ts`
- `scripts/apply-message-channels-prod.mjs` (local)

## Cambios de sesion
- Separacion de canales via Discord API + SQL.
- Avatar/layout mas grandes.

## Intentos fallidos
- Enfoque: `DISCORD_BOT_TOKEN` | Resultado: env no existe | Por que fallo: la clave real es `DISCORD_TOKEN`.

## Siguiente paso
Confirmar en Discord: bienvenida solo en bienvenidos, despedida en despedida, boost en boosteos; avatar se ve mas grande.
