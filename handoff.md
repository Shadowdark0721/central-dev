# Handoff

## Objetivo
Boost en embed enriquecido con el gato Rilakkuma (panel del medio), y tarjetas de bienvenida/despedida tipo poster lleno (no el sello chico en un rectangulo vacio).

## Estado actual
### Hecho
- Prod: `boostStyle=EMBED`, imagen recortada del jpg `Rilakkuma cat` (tercio del medio) subida a `guild-assets`. Descripcion del embed con el texto de agradecimiento. `boostMessage` = `{{userMention}}`.
- `CardRenderer` reserva el pie abajo para que no se corte, avatar/titulo mas grandes, canvas default 1024x500.
- CARD ahora manda el PNG dentro de un embed (`attachment://cartel.png`) para que Discord no lo muestre como adjunto suelto.
- Welcome/goodbye en prod actualizados a ese layout (siguen en CARD).

### No funciona
- Nada confirmado por el usuario.

### Sin probar
- Preview del dashboard y un mensaje real de join/leave/boost en Discord despues del deploy.

## Archivos en vuelo
- `apps/bot/src/modules/welcome/CardRenderer.ts`
- `apps/bot/src/modules/welcome/MessageStyleBuilder.ts`
- `packages/shared/src/messageStyle.ts`
- `scripts/seed-boost-embed-prod.mjs` (local, no commitear)
- `scripts/rilakkuma-cat-mid.png` (local, no commitear)

## Cambios de sesion
- Crop del collage de 3 gatos, upload, SQL de prod.
- Layout poster + embed wrapper para CARD.

## Intentos fallidos
- Ninguno nuevo en esta ronda.

## Siguiente paso
Confirmar en Discord: boost = embed con el gato del gorro marron; bienvenida/despedida = tarjeta grande llena, pie legible.
