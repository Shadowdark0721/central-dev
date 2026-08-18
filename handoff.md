# Handoff

## Objetivo
Apodos forzados: slash + dashboard, persistidos en DB, se restauran al cambiar apodo, al rejoin y cada 60s.

## Que se hizo
- Modelo `ForcedNick` (unique guildId+userId) en schema SQLite y Postgres + migracion `20260817000000_forced_nick`.
- `ForcedNickService`: force/release/list, restore en `GuildMemberAdd`/`GuildMemberUpdate`, sweep cada 60s.
- Slash `/mod apodo forzar|liberar|listar` (requiere admin del servidor).
- API: `GET/POST /api/guilds/:guildId/forced-nicks`, `DELETE .../:userId` (bridge `@central-dev/bot/forcedNick`).
- Dashboard: tab **Apodos forzados** en Moderacion (`ModeracionPage`).

## Estado actual
- Build local OK (shared/bot/api/web). SQLite dev con `db push` aplicado.
- Codigo listo para push/deploy; prod necesita tabla `ForcedNick` en Supabase.

## SQL prod (idempotente)
```sql
CREATE TABLE IF NOT EXISTS "ForcedNick" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "guildId" TEXT NOT NULL REFERENCES "Guild"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "nickname" TEXT NOT NULL,
  "setById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "ForcedNick_guildId_userId_key" ON "ForcedNick"("guildId", "userId");
CREATE INDEX IF NOT EXISTS "ForcedNick_guildId_idx" ON "ForcedNick"("guildId");
```

## No probado
- Flujo real en Discord post-deploy (forzar, intentar cambiar apodo, salir/entrar).
- Dashboard en prod con bot online.

## Siguiente paso
- Tras deploy: aplicar SQL en Supabase si 500 en forced-nicks; probar `/mod apodo forzar` y tab del dashboard.
