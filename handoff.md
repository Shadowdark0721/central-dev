# Handoff

## Objetivo
Listar de molestar en embed, no en una linea fea.

## Estado actual
### Funciona
- Contador en listar texto plano (`b3b17fb`). Usuario confirmo que el numero aparece.

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.

### Sin probar / sin pushear
- Embed de `/mod molestar listar`.

## Archivos en vuelo
- `apps/bot/src/commands/moderation.ts`

## Cambios de sesion
- Listar arma un embed: titulo Molestar, un field por target (pings, user, canal, quien, desde), footer con el total.

## Intentos fallidos
- Ninguno en el embed.

## Siguiente paso
Commit+push cuando pida. `/mod molestar listar` de nuevo tras el deploy.
