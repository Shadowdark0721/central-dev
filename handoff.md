# Handoff

## Objetivo
Reorganizar los foros del servidor de produccion de Central Dev: nombres claros, etiquetas obligatorias, un post fijado de normas por foro y moderar los posts que estan en el foro equivocado. Servidor real `Central Dev` (`1485419548571336737`).

## Estado actual
### MCP
- `apps/mcp-discord/` con 32 tools sobre Discord. Se compila con `pnpm mcp:build`.
- Perfiles: `--profile test` (`TEST_DISCORD_TOKEN`) y `--profile prod` (`DISCORD_TOKEN`). `--guild <id>` sobrescribe el guild del `.env`.
- Transporte REST, sin gateway: el bot y el MCP comparten token sin desconectarse.
- Registrado en CodeBuddy (`discord-prod`, `discord-tests-guild`, `discord-test`) y en Claude (`discord-prod`, `discord-test`).
- Tools nuevas de esta sesion: `warn_user` (mismo flujo que el bot: `Warn` + `AuditLog` + umbrales + DM), `forum_delete_warning` (mensaje de aviso + fila `ForumDeleteWarning` + auditoria), `pin_forum_post`, `read_forum_post`, y `get_channel` ahora devuelve `tags` y `require_tag`.

### Fase 1 completa: 8 foros
| Foro | ID | Etiquetas | require_tag | Post fijado |
|---|---|---|---|---|
| portafolio | `1534738048888082492` | 9 | si | `1563981144087728128` |
| comisiones | `1534738055389380748` | 15 | si | `1563982397731512390` |
| proyectos | `1534738061643223281` | 15 | si | `1563982397803069561` |
| marketplace | `1534738068106510427` | 10 | si | `1563996737566154783` |
| ayuda | `1534738029850132621` | 9 | si | `1563998009644028016` |
| tutoriales | `1541694008898883584` | 8 | si | `1563998028287971479` |
| recursos | `1534738074226000023` | 9 | si | `1563998053298475198` |
| promo-juegos | `1535045787074035833` | 11 | si | `1563998121271234603` |

- `tutoriales` se renombro de `├・🆘tutoriales` a `├・📚tutoriales`.
- `marketplace` conservo sus 4 etiquetas originales con el mismo id; se sumaron `Modelado`, `UI/UX`, `Animación`, `GFX`, `Audio`, `Normas`.
- `promo-juegos` se rehizo con `merge:false` para sacar el emoji del nombre y moverlo al campo `emoji`.
- Discord permite UN solo post fijado por foro. Hay que desfijar con `pin_forum_post` antes de fijar otro.

### Cambio de comportamiento del aviso de foro
- Antes: cualquier mensaje del dueno del post cancelaba el aviso (`status RESPONDED`).
- Ahora: responder NO cancela. El temporizador corre y el post se borra igual. `onOwnerMessage` solo escribe `FORUM_DELETE_WARNING_OWNER_REPLIED` en `AuditLog`.
- Solo staff con `canAccessDashboardWrites` cancela, por slash o boton.
- Motivo: los duenos respondian y se libraban del borrado aunque el post siguiera en el foro equivocado.

### Fase 2: moderacion
- portafolio (95 posts): 15 avisos. Dos se habian librado por respuesta y se borraron a mano (`1554904386336063579`, `1551725181217538078`); sus filas quedaron en `DELETED`.
- tutoriales: el post `cual es la manera mas facil de aprender scripts` se borro directo, sin aviso. El `Warn` que se habia creado quedo revocado (`revokedAt`).
- recursos: los 2 posts vacios duplicados (`Server con assets`, `Server Con ASETS`) se borraron. Los 2 avisos que se habian publicado (moon animator y pack de sonidos) quedaron cancelados y sus mensajes editados a "Aviso cancelado por staff".
- Criterio del usuario: recursos se deja quieto. Lo importante son los 3 foros principales (portafolio, comisiones, proyectos).

### Pendiente de fase 2
- Auditoria completa con `scope: "all"` (incluye archivados): `comisiones` 119 posts, `proyectos` 106. Las cifras de 24 y 73 de antes solo contaban activos.
- Aprobado por el usuario "quita lo que no vaya ahi". Se enviaron 57 avisos en total: 9 del primer lote y 48 del barrido completo.
- De `comisiones` a `proyectos`: 44 posts de reclutamiento de equipo (busco equipo, buscamos devs, busco builder/modelador/animador sin paga).
- De `proyectos` a `comisiones`: 4 encargos puntuales pagados (`1535850658387988520` builder para un video, `1536535348694487040` interfaces pago 100-200, `1543723132374753432` modelador 1k-2k RBX, `1556398859973042197` Editor ofreciendo servicio).
- De `proyectos` a `portafolio`: 2 (`1546665431149056060` solo comparte su link, `1563680313421463683` vfx de Clapz con ejemplos de su trabajo).
- Se dejaron donde estan, por ambiguos: `Busco animador` (`1549088006307315773`), `Contratando Modulador 3D` (`1544337391769362505`), `BUSCO UN EQUIPO ACTIVO` (`1539742242376257637`), `Busco Juego Para Ganar Experiencia` (`1546023540631801999`), `modelador 3d nuevo` (`1543141998096294038`).

### Criterio corregido por el usuario (2026-10-25)
- **proyectos**: reclutar equipo para un proyecto completo, aunque haya pago. `Busco Tester PAGO` de BloxZzard y `Ball Blox` van aqui.
- **comisiones**: encargo puntual a cambio de pago.
- **portafolio**: mostrar trabajo propio con ejemplos o imagenes, aunque mencione precios. El post `vfx` de Clapz va aqui.
- Avisos cancelados por aplicar mal el criterio: `1560128628333748314`, `1546973821209157723`, `1545567608592535603`, `1541009281443434496`, `1545992970677919904`, `1540325260044542114`, `1535617505308057651`. Cada uno tiene el mensaje editado explicando que fue error del staff.
- El aviso de `vfx` se reenvio apuntando a `portafolio` en vez de cancelarse: el post si se borra de proyectos, pero el destino correcto es portafolio.
- Todos los avisos son de 30 minutos y se borran solos con el `sweep` del bot. No se dio ningun `Warn`.
- marketplace, ayuda, tutoriales, recursos y promo-juegos no se tocan mas: solo quedan con la fase 1 (etiquetas, `require_tag` y post de normas).

## Modelo de canales aprobado
- `portafolio`: vitrina pasiva de trabajo terminado. Sin precio ni contratame.
- `comisiones`: pagas para que alguien haga una tarea puntual.
- `proyectos`: buscas equipo para un proyecto completo o largo plazo.
- `marketplace`: vendes un producto o asset ya hecho.
- `ayuda`: dudas tecnicas.
- `tutoriales`: guias paso a paso.
- `recursos`: libreria de assets, plugins y documentacion.
- `promo-juegos`: promocion de juegos propios de Roblox.

## Modulo de IA (2026-10-25)

- `apps/bot/src/modules/ai/AiConfig.ts`: lee todo de entorno. `AI_PROVIDER=gemini|opencode|mock`, `AI_BASE_URL`, `AI_MODEL_CHAT`, `AI_MODEL_CLASSIFIER`, `AI_TIMEOUT_MS`, `AI_DAILY_CALL_LIMIT`, `AI_USER_RATE_PER_MINUTE`, `AI_MAX_REPLY_CHARS`, `AI_FORUM_AUTODELETE`.
- `AiClient.ts`: REST puro, sin SDK. Gemini usa `:generateContent`; opencode usa `/chat/completions` (Zen, `https://opencode.ai/zen/v1`). Reintento una vez en 429/5xx.
- `AiGuard.ts`: rate limit por usuario (4/min), tope diario de llamadas (600) y tope de 40 acciones de moderacion por dia.
- `AiAssistantService.ts`: `chat()` responde a cualquiera; `interpretCommand()` solo funciona si `isOwnerUser`; `classifyPost()` para foros.
- `ForumClassifierService.ts`: rubrica por foro en `FORUM_RUBRICS`. En `ThreadCreate` clasifica y, si esta `fuera` con confianza `alta`, avisa y programa borrado a 30 minutos. **Por defecto solo loguea**: hay que poner `AI_FORUM_AUTODELETE=true` para que actue.
- Integracion: `OwnerChatModerationService.handleCommandish` usa la IA cuando el regex no matchea. El owner puede escribir "saca a X de una vez" y se traduce a `banea`. Cualquiera que mencione al bot recibe respuesta de Central. Las acciones siguen pasando por `executeOwnerCommand`, con sus validaciones de objetivo, self y owner.
- `ForumDeleteWarningService.startSystemWarning()`: variante sin `GuildMember` para que la IA pueda avisar.
- Modelo elegido: `gemini-3.5-flash-lite`, 0.7-1.4 s por llamada. `gemini-3.8-flash` da 503 y tarda hasta 83 s. Los modelos `-free` de OpenCode Zen dan 429 y los pagos 402 porque la cuenta no tiene saldo.
- Keys en `.env`: `GEMINI_API_KEY` y `OPENCODE_API_KEY`. Ambas se pegaron en el chat, hay que rotarlas.

## Archivos en vuelo
- Ninguno sin commitear al cerrar.

## Cambios de sesion
- `apps/mcp-discord/src/tools/moderation.ts`: `warn_user` y `forum_delete_warning`.
- `apps/mcp-discord/src/tools/forums.ts`: `pin_forum_post`, `read_forum_post`, error claro cuando el foro ya tiene un post fijado.
- `apps/mcp-discord/src/tools/read.ts`: `get_channel` devuelve `tags` y `require_tag`.
- `apps/mcp-discord/src/discord.ts`: `assertCanActOnMember` rechaza al propio bot, deja pasar a miembros sin roles.
- `apps/bot/src/modules/moderation/ForumDeleteWarningService.ts`: sin cancelacion por respuesta, textos del embed actualizados.
- `apps/bot/src/events/index.ts`: mensaje de log del handler.
- `apps/api/src/routes/moderation.ts`: `POST /guilds/:guildId/warnings`.
- `apps/bot/package.json`: export `./services` para que la API importe `moderationService`.
- `memory.md`: nota del cambio de comportamiento del aviso.

## Intentos fallidos
- `typescript@5.5.0` y `@types/node@24.0.0` no existen como version exacta. Se usaron rangos `^`.
- `flags: 2` en el body de creacion de post de foro se ignora; hay que hacer `PATCH` despues.
- `require_forum_tags` falla con "no tags available that can be set by non-moderators" si se llama justo despues de crear etiquetas. Reintento de 3 intentos con 500 ms.
- El primer post de portafolio se creo con saltos de linea colapsados por el escapado del shell. Se corrigio editando el mensaje y pasando el contenido por un modulo `.mjs` en vez de `printf`.
- `list_forum_posts` con `limit` mayor a 25 devuelve error de Discord.
- `read_messages` devuelve los ultimos mensajes, no el inicial. Para el mensaje inicial hace falta `read_forum_post`, que pide `GET /channels/{threadId}/messages/{threadId}`.
- El primer texto de normas de marketplace, ayuda y promo-juegos citaba foros inexistentes (`busco-equipo`, `ofertas`). Se corrigio con `edit_message` a `proyectos` y `comisiones`.

## Notas de verificacion
- Tras cambiar codigo del MCP hay que correr `pnpm mcp:build`.
- Para pruebas manuales usar un modulo `.mjs` con el payload y un driver que hable MCP por stdio; nunca armar JSON con `printf`.
- Los logs del MCP van a stderr; stdout es el canal JSON-RPC.
- El `.env` apunta `DISCORD_GUILD_ID` al guild de pruebas. El MCP de produccion necesita `--guild 1485419548571336737`.
- El bot tiene que redeployarse en Render para que el cambio de "responder no cancela" tome efecto.

## Siguiente paso
Seguir la fase 2 por foro, empezando por `marketplace` (19 posts) y `comisiones` (24). Criterio: pedir/contratar va en comisiones o proyectos, vender va en marketplace, mostrar va en portafolio, dudas en ayuda, guias en tutoriales, assets en recursos.
