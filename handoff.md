# Handoff — Central Dev

## Objetivo

Boton en dashboard para guardar el estilo real de canales (nombres/emojis/permisos editados a mano en Discord) y usarlo al crear tickets / setup.

## Estado actual

### Listo para push
- `Guild.channelStyle` Json en schema SQLite + postgres; columna aplicada en Supabase.
- `POST /api/guilds/:guildId/channels/capture-style` captura categoria/panel/transcripciones (+ template de ticket si hay uno abierto).
- Setup / aplicar permisos / open ticket usan la plantilla si existe.
- Nombres de ticket por defecto: `{emoji}-{slug}-{number}`.
- Dashboard: boton **Guardar estilo de canales** + resumen del estilo capturado.

## Archivos en vuelo
- `packages/db/prisma/schema.prisma` (+ postgres + migraciones)
- `packages/shared/src/channelStyle.ts`, `naming.ts`, `types.ts`, `validators.ts`, `index.ts`
- `apps/bot/src/modules/tickets/channelStyle.ts`, `TicketService.ts`
- `apps/bot/src/modules/setup/SetupService.ts`, `setup.ts`
- `apps/api/src/routes/setup.ts`, `guilds.ts`
- `apps/web/src/pages/ConfigPage.tsx`
- `memory.md`, `handoff.md`

## Siguiente paso
Commit + push. Usuario: editar canales en Discord, abrir un ticket de muestra si quiere template de tickets, pulsar **Guardar estilo de canales**.
