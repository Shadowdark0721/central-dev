# Handoff

## Objetivo
Sistema de mensajes borrados: captura todo mensaje eliminado en Central Dev (texto, GIFs, audio, imagen, video, stickers, embeds) con quien lo borro, guardado en DB, purga a 3 dias, botones Guardar/Eliminar, dashboard con filtros.

## Estado actual
### Hecho
- Modelo `DeletedMessage` en schema.prisma + schema.postgres.prisma + migraciones SQLite/Postgres.
- `DeletedMessageService`: cache de mensajes en memoria (MessageCreate, TTL 10min, tope 600), captura en MessageDelete/MessageBulkDelete con resolucion de ejecutor via audit log (throttle 2s), purga cada 1h (borra saved=false expirados). Gateado por env `DELETED_MESSAGES_ENABLED` (default true).
- Eventos cableados: MessageCreate captura snapshot, MessageDelete/MessageBulkDelete guardan registro.
- `env.ts`: flag `deletedMessagesEnabled`.
- `boot.ts`: arranque de purga si flag activo.
- API `GET /api/guilds/:guildId/deleted-messages` con filtros authorId, channelId, from, to, saved, kind + paginacion + nombres de canal.
- API `DELETE .../:id` elimina registro antes de purga, escribe audit.
- API `POST .../:id/save` toggle saved=true/false, escribe audit.
- API `POST .../purge` vacia no guardados, escribe audit.
- Dashboard `DeletedMessagesPage` (ruta `deleted-messages`, nav Modulos > Mensajes borrados): filtros (autor, canal, fecha, estado, tipo), listado con avatar/autor/borrado-por/contenido/adjuntos/stickers/embeds, botones Guardar siempre / Eliminar registro, boton Vaciar no guardados con confirmacion, paginacion.
- DTOs `DeletedMessageDTO`, `DeletedMessageListDTO`, `DeletedAttachmentDTO`, `DeletedStickerDTO` en shared types.
- Constante `DELETED_MESSAGES_RETENTION_DAYS = 3` en shared.
- Build + lint de bot, api, web, shared, db: pasan.

### No funciona
- Nada confirmado por el usuario tras la sesion.
- `DB_PUSH` local: schema aplicado, pero no se verifico en SQLite real.
- SimulateFlow: no se agrego seccion `deletedMessages` (requiere editar `apps/bot/scripts/simulateFlow.ts`, archivo grande excluido del grafo).

### Sin probar
- Redeploy Render completo.
- Captura real de mensajes borrados en Discord (MessageDelete/MessageBulkDelete).
- Resolucion de ejecutor via audit log (puede fallar si el bot no ve el audit log o rate limit).
- Dashboard con datos reales.
- La purga automatica cada 1h.
- Filtros en el dashboard (authorId, channelId, fechas, saved, kind).

## Archivos en vuelo
- `packages/db/prisma/schema.prisma` — modelo DeletedMessage + relation en Guild
- `packages/db/prisma/schema.postgres.prisma` — idem
- `packages/db/prisma/migrations/20260825000000_deleted_messages/migration.sql`
- `packages/db/prisma/migrations-postgres/20260825000000_deleted_messages/migration.sql`
- `packages/shared/src/constants.ts` — DELETED_MESSAGES_RETENTION_DAYS
- `packages/shared/src/types.ts` — DTOs DeletedMessage*
- `apps/bot/src/modules/deletedMessages/DeletedMessageService.ts` — servicio principal
- `apps/bot/src/services.ts` — import + singleton
- `apps/bot/src/events/index.ts` — cableado
- `apps/bot/src/env.ts` — flag
- `apps/bot/src/boot.ts` — start purge
- `apps/api/src/routes/deletedMessages.ts` — rutas API
- `apps/api/src/routes/index.ts` — registro
- `apps/web/src/pages/DeletedMessagesPage.tsx` — dashboard
- `apps/web/src/App.tsx` — ruta
- `apps/web/src/components/DashboardLayout.tsx` — nav

## Cambios de sesion
- Sistema completo de mensajes borrados con captura, DB, API, dashboard y purga.
- 14 archivos modificados + 4 archivos nuevos.

## Intentos fallidos
- (ninguno)

## Siguiente paso
Redeploy Render (push a main), hard refresh dashboard, probar que los mensajes borrados aparezcan y funcionen los botones Guardar/Eliminar/Vaciar.