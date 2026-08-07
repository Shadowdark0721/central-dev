# Handoff

## Objetivo
Quitar texto "Panel de tickets actualizado" y arreglar confusion Central Dev vs Tests.

## Estado
- Causa: se sembraba/republicaba en guild Tests (`1534393063961788476`). Prod real es **Central Dev** `1485419548571336737`.
- Main: razon Postulacion a staff creada, panel editado (sin content banner), 6 opciones con staff encima de Otro.
- Tests: mismo panel limpio (content vacio).
- Preguntas de aplicacion copiadas de Tests a Main.

## Archivos en vuelo
- `memory.md` (IDs de ambos guilds).

## Intentos fallidos
Ninguno.

## Siguiente paso
Usuario abre el select en **Central Dev** canal ticket; debe ver Postulacion a staff. Dashboard con Central Dev seleccionado ya apunta al guild correcto.
