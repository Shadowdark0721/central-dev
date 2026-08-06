# Handoff — Central Dev

## Objetivo

Arreglar apertura de tickets rota (`CHANNEL_PARENT_INVALID`), select del panel que se quedaba bugueado al fallar, y permisos de canales (panel solo lectura, transcripciones solo staff, tickets privados al rol configurado). Configurable desde el dashboard.

## Estado actual

### Publicado
- Commit `7b937d7` pusheado a `main` (`tickets: categoria fantasma, select clavado y permisos de verdad`). Render deberia estar desplegando.

### Tras el deploy
1. Dashboard: setear roles staff/admin/cerrar + categoria valida.
2. Guardar o boton **Aplicar permisos**.
3. Si la categoria no existe en Discord: **Configurar automaticamente**.
4. Verificar: abrir ticket, select se resetea, canal privado, `#abrir-ticket` sin escritura, `#transcripciones` solo staff.

## Archivos en vuelo
- Ninguno relevante (fase mergeada en main). Queda untracked local `.tmp_check_migration.ps1` (basura, no committear).

## Intentos fallidos
- Ninguno en el push.

## Siguiente paso
Esperar deploy de Render y validar el checklist de arriba en el servidor real.
