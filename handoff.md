# Handoff

## Objetivo
Arreglar CSP que bloqueaba GIFs/mp4 de Tenor en el dashboard de mensajes borrados.

## Estado actual
### Hecho
- Tabla `DeletedMessage` creada en Supabase prod (sesion previa).
- CSP: agregado `mediaSrc: ["'self'", "https:"]` en `apps/api/src/server.ts` (antes caia a default-src 'self' y bloqueaba media.tenor.com).
- memory.md actualizado.

### No funciona / sin confirmar
- Redeploy Render pendiente tras push.
- Hard refresh del dashboard tras deploy.

### Sin probar
- Que el video/GIF de Tenor se reproduzca en la tarjeta de mensaje borrado.

## Archivos en vuelo
- `apps/api/src/server.ts` — mediaSrc CSP
- `memory.md` / `handoff.md`

## Cambios de sesion
- CSP media-src para Tenor/Giphy/Discord CDN.

## Intentos fallidos
- (ninguno)

## Siguiente paso
Push + deploy Render, hard refresh, verificar GIF Megamierdon.
