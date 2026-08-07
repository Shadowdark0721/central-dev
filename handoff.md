# Handoff

## Objetivo
Que en Central Dev real aparezcan Apps de postulacion y `/postulacion aprobar|rechazar` sin pedir ID.

## Estado
- Causa: `deployCommands` solo ponia comandos en `DISCORD_GUILD_ID` (Tests `...8476`). En prod quedaban schemas viejos (slash con ID, sin menús Aprobar/Rechazar).
- Fix: sync a todos los guilds del bot + `DISCORD_GUILD_IDS`. Ya se forzo deploy local de 11 comandos a prod+tests. Render env `DISCORD_GUILD_IDS` actualizado.
- Codigo en push a `main`.

## Archivos en vuelo
Ninguno critico.

## Intentos fallidos
Ninguno.

## Siguiente paso
Usuario: en el canal del ticket de postulacion, `/postulacion aprobar` (sin ID) o Apps -> Central Dev Resurfaced -> Aprobar/Rechazar postulacion. Si Discord cachea, Ctrl+R o esperar ~1 min.
