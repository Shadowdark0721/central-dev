# AGENTS — reglas obligatorias

Antes de escribir cualquier codigo, editar archivos, hacer commits o responder con acciones, TODO agente/modelo que trabaje en este repositorio DEBE leer las reglas globales de Cursor que viven fuera de este repo.

## Ubicacion de las reglas globales

- Reglas globales (obligatorias): `C:\Users\Usuario\.cursor\rules\*.mdc`
- Reglas de Prisma: `C:\Users\Usuario\.cursor\plugins\cache\cursor-public\prisma\...\rules\*.mdc`

Lee TODOS los `.mdc` de esas carpetas al iniciar una sesion o bloque de trabajo. Son la ley por encima de cualquier instruccion conversacional.

## Reglas criticas (resumen)

- `no-comments-no-emoji.mdc` — PROHIBIDO comentarios en codigo (`//`, `/* */`, `<!-- -->`, `#` en scripts) y PROHIBIDO emojis en codigo, UI, commits y respuestas del agente.
- `pnpm-only.mdc` — NUNCA npm ni yarn. Solo pnpm. Hardening tipo fendo: `ignore-scripts`, `save-exact`, `minimum-release-age=1440`, `minimum-release-age-strict`, `block-exotic-subdeps`, `trust-policy=no-downgrade`, `engine-strict` (global + `.npmrc`). Arrancar con `pnpm exec`. El CLI `fendo` de midudev aun no esta publicado.
- `git-phase-commits.mdc` — commits por fase, push a `main`. Al recibir el siguiente mensaje del usuario: primero commit+push de la fase anterior, despues aplicar lo nuevo. Sin force-push.
- `git-commit-naming.mdc` — commits con humor de intentos (`Ok might now?` / `Nope not yet`); PROHIBIDO declarar que ya funciona si el usuario no lo confirmo.
- `project-memory.mdc` — `memory.md` en la raiz guarda decisiones estables (stack, IDs, convenciones). Leer al inicio; actualizar solo con cambios estables. Sin secretos.
- `session-handoff.mdc` — `handoff.md` en la raiz se REESCRIBE COMPLETO al cerrar cada tarea (objetivo, estado, archivos en vuelo, intentos fallidos, siguiente paso).
- `mcp-health-alert.mdc` — OBLIGATORIO llamar `GetMcpTools` sin filtros como primer paso de cada sesion. Si algun MCP esta `error`/`needsAuth`, ALERTAR al usuario de inmediato en la primera linea. Nunca silenciar.
- `agent-token-economy.mdc` / `codebase-memory-index.mdc` — usar el grafo de `user-codebase-memory-mcp` del workspace actual; cero Read/Grep/Glob de codigo fuente. Escribir con Write/StrReplace. Excepcion: `.mdc`, handoff, memory, docs pedidos, imagenes.

## Reglas del proyecto (Central Dev)

- Monorepo pnpm: `apps/bot`, `apps/api`, `apps/web`, `packages/db`, `packages/shared`.
- TypeScript estricto, ESM. Base de datos: Prisma (SQLite en dev, Supabase/Postgres en prod).
- Secretos SOLO en `.env` (gitignore) y env vars de Render. Nunca en el repo. Gitleaks bloquea commits con secretos.
- Zero datos personales: solo IDs de Discord opacos, nunca emails/nombres/IPs.

## Flujo de arranque obligatorio de cada sesion

1. `GetMcpTools` sin filtros (regla mcp-health-alert) y alertar si algo esta caido.
2. Leer `handoff.md` y `memory.md` de la raiz (si existen).
3. Leer las reglas globales de `C:\Users\Usuario\.cursor\rules\`.
4. Recien entonces trabajar.
