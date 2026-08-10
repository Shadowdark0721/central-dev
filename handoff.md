# Handoff

## Objetivo
Categoria del dashboard visible SOLO para el dueno donde se gestiona el acceso de otros usuarios: por servidor (guild), con 2 niveles — Ver (VIEW, solo lectura) y Usar (FULL, lectura + escritura). El backend bloquea cualquier POST/PUT/DELETE para usuarios VIEW.

## Que se hizo
- Fase previa (ya commit + push): fix OAuth redirect, commit `73f4f26`.
- Fase actual (acceso al dashboard):
  - `packages/db/prisma/schema.prisma` y `schema.postgres.prisma`: modelo `DashboardAccess` (+ enum `DashboardAccessLevel { VIEW FULL }`) con `@@unique([guildId, userId])` e `@@index([guildId])`.
  - `packages/shared/src/types.ts`: `accessLevel?` en `ManageableGuildDTO`, y DTOs `DashboardAccessLevelValue`, `GuildAccessEntryDTO`, `GuildAccessListDTO`.
  - `apps/api/src/plugins/auth.ts`: nuevo guard `requireSession` (solo sesion, para `/me`); `requireAuth` queda owner-only; `requireGuildAdmin` ahora permite owner (siempre) o usuario con `DashboardAccess` en esa guild (VIEW: solo GET/HEAD/OPTIONS; FULL: todo). Se removio el chequeo de `apiConfig.adminRoleIds`.
  - `apps/api/src/routes/auth.ts`: el gate de login permite owner o quien tenga grants; la sesion lista como `guilds` los manageable (owner) o los guilds concedidos con su `accessLevel` (no-owner); upsert de `dashboardUser` igual. `/me` paso de `requireAuth` a `requireSession`.
  - `apps/api/src/routes/access.ts` (nuevo, registrado en `routes/index.ts`): GET/PUT `guilds/:guildId/access` y DELETE `guilds/:guildId/access/:userId`, todos owner-only (`requireAuth`). PUT hace upsert por `{ userId, level }`.
  - `apps/web/src/pages/AccessPage.tsx` (nuevo): lista de accesos, agregar por ID de Discord + nivel, cambiar nivel y quitar acceso. Con preview mock en `lib/api-client.ts`.
  - `apps/web/src/components/DashboardLayout.tsx`: nueva NavSection "Control" con item "Acceso", renderizada solo cuando `isOwner`.
  - `apps/web/src/App.tsx`: ruta `acceso` dentro de `/:guildId`.

## Estado actual
- `pnpm exec tsc` OK en api y web; `packages/shared` recompilado (exporta DTOs nuevos); `prisma generate` + `db:push` OK (SQLite dev sync).
- Migracion de prod RESUELTA: el deploy tenia el codigo pero faltaba la tabla en Supabase porque Render NO corre `migrate deploy` (solo `prisma generate` en build) y yo solo habia aplicado `db:push` a SQLite. Aplicado via Management API de Supabase (`POST /v1/projects/lljiyafofhjqlwkssbdt/database/query`): tabla `DashboardAccess` + enum `DashboardAccessLevel` (VIEW/FULL) + indices (pkey, unique guildId_userId, guildId_idx) creados y verificados. Tambien quedo la migracion `20260817000000_dashboard_access` en `prisma/migrations-postgres` por si alguna vez se usa.
- Working tree con la fase actual SIN commit ni push (git-phase-commits: al llegar el proximo mensaje). Render corre hasta `73f4f26` + deploy automatico pendiente del commit `5e3f10d`.

## No probado
- En vivo: login de un usuario VIEW/FULL concedido (OAuth, sesion con guilds y accessLevel).
- Bloqueo real de escritura para VIEW en certifica una sola ruta mutante (p.ej. `PUT config`) y ver el 403.
- Confirmar que exports (`community.ts`, `requireGuildAdmin`) siguen funcionando para owner.

## Archivos en vuelo
- `apps/api/src/plugins/auth.ts`, `apps/api/src/routes/auth.ts`, `apps/api/src/routes/access.ts`, `apps/api/src/routes/index.ts`
- `packages/shared/src/types.ts` (+ dist), `packages/db/prisma/schema.prisma`, `schema.postgres.prisma`, `dev.db`
- `apps/web/src/pages/AccessPage.tsx`, `apps/web/src/App.tsx`, `apps/web/src/components/DashboardLayout.tsx`, `apps/web/src/lib/api-client.ts`
- `memory.md`, `handoff.md`

## Siguiente paso
- Probar el flujo completo en dev (login como owner, conceder VIEW/FULL, login del usuario concedido, verificar 403 en mutaciones).
- Objetivo 2 opcional: aviso de "solo lectura" en la UI para usuarios VIEW (los POST devuelven error claro del backend).