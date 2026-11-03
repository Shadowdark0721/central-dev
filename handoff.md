# Handoff

## Objetivo

Cerrar el bypass de la guardia de contenido: las reacciones ofensivas a mensajes de Central o de usuarios protegidos deben castigarse igual que las del creador, y un mensaje con "gay" u "oge" usado como insulto ya no debe pasar de largo.

## Estado actual

- `OwnerReactionGuard.ts` protege mensajes del creador, del dueño del servidor (`guild.ownerId`), de Central (el bot) y de `PROTECTED_DISCORD_USER_IDS`.
- Los usuarios protegidos no reciben castigo por reaccionar.
- `handleProtectedMessage` corre primero en `OwnerChatModerationService.onMessage`; detecta terminos directos, espaciados y con leet, y en casos ambiguos exige mencion o respuesta a un protegido o mencion a Central.
- Castigo: borrado del mensaje, mute forzado de 5 minutos y aviso publico.
- `pnpm --filter @central-dev/bot build` compila limpio.
- Pruebas manuales de `detectOffensiveText` y de `handleProtectedMessage` con mocks pasan para "gay", "oge", "g a y", "sos gay" y "maricon"; "soy gay" y "mi amigo es gay" no se castigan.
- `PROTECTED_DISCORD_USER_IDS` en `render.yaml` apunta a `1091186647992901715` (Lean Ramirez) como Leandro. Confirmar con el dev si es la persona correcta.

## Archivos de la fase

- `apps/bot/src/modules/moderation/OwnerReactionGuard.ts`
- `apps/bot/src/modules/moderation/OwnerChatModerationService.ts`
- `apps/bot/src/events/index.ts`
- `apps/bot/src/env.ts`
- `.env.example`
- `render.yaml`
- `memory.md`

## Intentos fallidos

- La primera version volvia false en mensajes directos como "gay" porque el veredicto no directo no llegaba a confirmarse. Se agrego el flag `direct`.
- El primer test con `tsx` fallo por no cargar `DOTENV_CONFIG_PATH` y despues por correr desde la raiz; se corrio desde `apps/bot`.

## Siguiente paso unico

- Verificar en vivo que el mute por reaccion a un mensaje de Central funciona y que "gay" suelto en el canal se borra y mutea. Si Leandro no es Lean Ramirez, corregir `PROTECTED_DISCORD_USER_IDS` en Render.
