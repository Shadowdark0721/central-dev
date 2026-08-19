# Handoff

## Objetivo
Que las tarjetas de bienvenida, despedida y boost dejen de verse recortadas, y dejar en prod un mensaje de cada tipo (boost con gatito de fondo).

## Estado actual
### Hecho
- `CardRenderer` ahora escala avatar/textos para que quepan dentro del canvas, recorta el fondo al rectangulo y no usa `font-weight: 900`.
- Preview del dashboard: se quito `maxHeight: 320`, `overflow: hidden` y `liquid-glass` sobre el PNG.
- Estilo CARD ahora manda el texto (mencion) junto al PNG.
- Prod (guild `1485419548571336737`): welcome/goodbye/boost en CARD, habilitados. Despedida y boost apuntan al mismo canal que bienvenida (`1536240375604318208`) porque no tenian canal propio. Boost card con imagen de gatito en `guild-assets`.

### No funciona
- El recorte en Discord/dashboard **no esta testeado** por el usuario.
- El deploy del renderer nuevo puede no haber salido todavia.

### Sin probar
- Preview PNG en el dashboard publicado tras el deploy.
- Join / leave / boost reales en Discord.
- Que el gatito se vea bien con el overlay.

## Archivos en vuelo
- `apps/bot/src/modules/welcome/CardRenderer.ts`
- `apps/web/src/components/CardStyleEditor.tsx`
- `packages/shared/src/messageStyle.ts`
- `scripts/seed-welcome-boost-prod.mjs` (local, no commitear)

## Cambios de sesion
- Layout del PNG: padding, wrap de texto, clamp del avatar.
- Preview CSS sin recorte.
- Defaults y copy de welcome/goodbye/boost.
- Seed de prod via Management API + Storage.

## Intentos fallidos
- Enfoque: grafo `search_code` de CardRenderer | Resultado: 0 hits tras reindex full | Por que fallo: esos archivos no entran al indice MCP.
- Enfoque: GET bucket `guild-assets` | Resultado: 400 NoSuchBucket | Por que fallo: el bucket no existia; se creo y se subio.

## Siguiente paso
Confirmar en el dashboard publicado y en Discord si la tarjeta se ve entera (avatar + titulo + username) y si el boost muestra el gatito.
