# Handoff

## Objetivo
Sesion de privacidad + Live Share. Instalar y configurar Live Share en Cursor, y auditar que no se revele informacion personal (nombre, correo) del usuario en el repo, en git ni en GitHub. Cierre: reescritura del historial de git para eliminar datos personales de commits viejos.

## Que se hizo
- Live Share instalado en Cursor: `ms-vsliveshare.vsliveshare` 1.1.122, desde VSIX descargado del marketplace oficial de Microsoft (Open VSX no lo tiene; `cursor --install-extension` no lo encontraba). Requiere reiniciar Cursor para activarse.
- Config en `settings.json` de Cursor (privacidad): `guestApprovalRequired: true`, `anonymousGuestApproval: "prompt"`, `allowGuestCheckout: false`, `shareExternalFiles: false`, `autoShareServers: false`. El usuario pidio abrir colaboracion: `autoShareTerminals: true`, `allowGuestDebugControl: true`, `allowGuestTaskControl: true`, `allowGuestCommandControl: true`.
- `.vsls.json` en la raiz del repo: excluye de las sesiones `.env*`, `node_modules`, `dist`, `build`, `*.db`, `memory.md`, `handoff.md`.
- Auditoria de datos personales: git config y ~120 commits usan el noreply de GitHub (`257070193+ShadowDark696@users.noreply.github.com`), repo privado, email publico de GitHub privado, colaboradores solo `ShadowDark696` (admin) y `centraldevresurfaced` (push, la de Render). `.env` no trackeado. Sin correos en el codigo.
- Hallazgos y fixes: `memory.md` (trackeado) tenia correos reales de cuentas de Render; se sanearon del contenido actual. El usuario pidio NO borrar `memory.md`/`handoff.md` del repo, solo quitar sus datos. `simulateFlow.ts`: mock "Emmanuel" renombrado a "Shadow".
- REWRITE DE HISTORIAL: `git filter-repo --replace-text` (correos -> vacio, "Emmanuel" -> "Shadow") sobre `main` + force-push. Los 6 commits viejos ya no contienen el correo. Nuevo HEAD `fac05e5`. Deploy en Render automatico tras el push: **live**.

## Estado actual
- `main` = `fac05e5` (historia reescrita, sin datos personales), sincronizado con `origin/main`.
- Prod Render live con `fac05e5`; health 200 `{"status":"ok"}`.
- Rama local `backup/history-original` conserva la historia vieja (NO pusheada; contiene los datos personales viejos en memoria local; borrar cuando el usuario confirme).
- Working tree limpio salvo `handoff.md` (este archivo). OJO: `git filter-repo` hace hard-reset al final y descarta cambios sin commitear; no hay cambios perdidos de codigo (la fase community estaba commiteada en `b4954a7`), solo se perdio una version vieja de este handoff.

## No probado
- Live Share en vivo: requiere reiniciar Cursor, loguearse con la cuenta GitHub `ShadowDark696` (NO cuenta Microsoft, para no exponer correo personal), y abrir una sesion con alguien.

## Archivos en vuelo
- `handoff.md` y `memory.md` (actualizados, sin commitear).

## Siguiente paso
- Reiniciar Cursor y probar Live Share logueado con GitHub.
- Decidir si borrar la rama local `backup/history-original` (elimina la unica copia local de la historia vieja).
- Recordatorio: quien haya clonado el repo antes del rewrite (Render ya re-desplego OK) necesita re-clonar; no hay otros clones conocidos.
