# Handoff

## Objetivo
Comando Cancelar decision (deshacer aprobar/rechazar) + 503 del dashboard.

## Estado
- Live `07daa1c` / `dep-d9ql02psrm7s73bkl1ng`. Health 200. `/config` sin cookie da 401 (esperado), no 503.
- `/postulacion cancelar-decision` + Apps `Cancelar decision`. Vuelve a PENDING; si estaba anunciado intenta quitar rol.
- Message Apps (5/5): Aprobar, Rechazar, Cancelar decision, Recibida, Convertir. Añadir/Quitar ticket solo Apps sobre usuario.
- 503 durante deploy: normal en Render (cae API + static). Recargar cuando health OK.

## Archivos en vuelo
- Untracked: `apps/bot/scripts/.tmp_patch_convert_menu.mjs`, `apps/bot/scripts/.tmp_seed_images.mjs`

## Intentos fallidos
Ninguno.

## Siguiente paso
Probar en Discord: Apps > Cancelar decision o `/postulacion cancelar-decision` en un ticket ya decidido. Recargar Discord si no aparece el menu.
