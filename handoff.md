# Handoff

## Objetivo
Postulacion middleman con flujo completo paralelo al de staff: intercambio de orden en el panel (middleman donde estaba staff), categoria propia en el dashboard con toggle abrir/cerrar, roles configurables, formulario automatico y deploy en produccion.

## Estado actual
### Hecho
- FASE ANTERIOR (formulario middleman + seccion en panel + razon en prod) commiteada y pusheada: `d02bb8c`, `82249de`, `76fd202`.
- Schema (ambos .prisma + migraciones `20260903000000_middleman_applications` en migrations y migrations-postgres): Guild + `middlemanApplicationsOpen` (default true) y `middlemanApplicationRoleId`; tablas nuevas `MiddlemanApplicationReviewRole` y `MiddlemanApplicationAnnounceRole` (unique guildId+roleId, FK cascade).
- `packages/shared`: `GuildConfigDTO` + `configUpdateSchema` con `middlemanApplicationsOpen`, `middlemanApplicationRoleId`, `middlemanApplicationReviewRoleIds`, `middlemanApplicationAnnounceRoleIds`.
- API `guilds.ts`: loadConfig mapea las 2 tablas nuevas; ROLE_TABLES + PUT sincronizan `middlemanReview`/`middlemanAnnounce`.
- API `applications.ts`: query `?kind=staff|middleman` en listado (filtro por reasonLabel contains "iddleman"; staff = NOT) y en announce/terminate (pasa kind al bot).
- Bot `applications.ts` (bridge): `announceApplications`/`terminateApplications` aceptan kind.
- Bot `ApplicationService`: helper `applicationKindFilter` + `applicationRoleIdFor` (label /middleman/i -> rol middleman); announce/terminate filtran por kind; titulo del anuncio "Nuevos miembros del Middleman Department" para kind middleman; cancelar decision quita el rol correcto.
- Bot `TicketService.open`: si el label es middleman usa `middlemanApplicationsOpen`, si no `applicationsOpen` (mismo aviso de cerradas).
- Bot `util/admin.ts`: `canReviewApplications`/`canAnnounceApplications` aceptan roles de staff O middleman (mismos comandos /postulacion y Apps).
- Bot `commandPermissions.ts`: los roles middleman entran en reviewPerms y slashPerms del sync.
- Bot `PanelService.build`: seccion POSTULACIONES ABIERTAS con middleman primero (donde estaba staff).
- Dashboard `PostulacionesPage`: 4 tabs (Configuracion, Postulaciones, Config Middleman, Postulaciones Middleman). `MiddlemanConfigTab` = toggle abrir/cerrar + rol asignado al aceptar + canal de anuncios (compartido) + roles que revisan + roles que anuncian. `ListTab` parametrizado con kind (staff excluye middleman; batch announce/terminate envia kind).
- `api-client.ts` mocks y `AuditoriaPage` labels de auditoria actualizados.
- Build de shared/bot/api/web OK; `pnpm db:push` local OK.
- Prod Supabase (via `scripts/apply-middleman-swap-prod.mjs`): DDL aplicado (2 columnas + 2 tablas con FK e indexes), swap de sortOrder (`middlemanappmain01` -> 2, `staffappmain01` -> 7) y PATCH 200 del panel (menu: Soporte | Bug | Middleman | Verificacion Dev | Academia | Staff | Otro; descripcion con middleman primero).
- Push `88f6b2e` y deploy Render disparado (auto-deploy).

### No hecho / decisiones
- El formulario de middleman sigue siendo texto fijo en `MIDDLEMAN_APPLICATION_FORM` (shared); el editor de "Formulario" del dashboard (applicationQuestions) es solo del flujo modal de staff, que es codigo muerto. No se duplico para middleman.
- Imagenes de aceptacion/bienvenida/rechazo/recibida y canal de anuncios se comparten con staff (guild-level).
- canReview/canAnnounce aceptan roles de ambos tipos: un anunciante de staff tambien puede disparar el batch de middleman y viceversa; el batch filtra por kind del tab donde se pulse.

## Intentos fallidos
- (Fase anterior) INSERT sin `updatedAt` en Supabase -> 23502; siempre incluir `"updatedAt" = now()` en SQL directo.
- Ninguno en esta fase; builds y push a la primera.

## Archivos en vuelo
- Sin cambios sin commitear relevantes. Scripts de sesion sin trackear: `apply-middleman-prod.mjs`, `apply-middleman-swap-prod.mjs` (idempotentes), `check-prod-state-middleman.mjs`.

## Siguiente paso
- Verificar en Discord (tras deploy `bad5429`): `/postulacion convertir` convierte a postulacion de staff y `/postulacion convertir-middleman` a middleman (cada uno toma su razon por label, no por sortOrder). Probar tambien abrir ticket "Postulacion a middleman" y el toggle de Config Middleman.
- Configurar en dashboard (Config Middleman): rol asignado al aceptar, roles que revisan y roles que anuncian (requiere re-login OAuth para el sync de comandos).

## Correccion posterior (2026-09-03, `bad5429` + `e813583`)
- `convertByChannel` seleccionaba la primera razon isApplication por sortOrder; tras el swap ese orden ponia middleman primero y convertir mandaba middleman en vez de staff. Ahora `convertByChannel(channelId, actorId, kind)`: kind staff busca razon isApplication SIN /middleman/i, kind middleman la que SI matchea. Slash: `/postulacion convertir-staff` y `/postulacion convertir-middleman`. Mensajes de error diferenciados.
