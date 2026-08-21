# Handoff

## Objetivo
Auditoria de seguridad: comandos peligrosos solo dashboard FULL, y que no aparezcan si no tenes acceso.

## Estado actual
### Hecho
- `/molestar`, `/monitor`, `/purge`, `/limpiar` separados de `/mod`.
- Runtime gate: `canAccessDashboardWrites` (owner + DashboardAccess FULL).
- `syncApplicationCommandPermissions` tambien aplica:
  - dashboard-only: esos 4 comandos
  - staff: `/mod`, `Moderar`, `Advertencias` (roles ban/kick/mute/warn/admin + FULL)
- Sync al guardar config del guild y al conceder/quitar acceso dashboard.

### No funciona
- Nada confirmado tras deploy.

### Sin probar
- Redeploy + re-login OAuth + guardar Acceso o Config para forzar sync.
- Verificar que un admin Discord sin grant FULL no pueda ejecutar `/molestar` (runtime) y que un miembro sin roles/mod grant no vea `/mod`.

## Archivos en vuelo
- `apps/bot/src/commands/moderation.ts`
- `apps/bot/src/commandPermissions.ts`
- `apps/api/src/routes/access.ts`
- `apps/api/src/routes/guilds.ts`
- `memory.md`

## Cambios de sesion
- Split + gates + sync de visibilidad de comandos peligrosos.

## Intentos fallidos
- Ninguno en esta fase.

## Siguiente paso
Deploy, re-login, sync permisos desde el dashboard, y probar visibilidad en Discord.
