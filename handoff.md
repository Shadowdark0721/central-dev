# Handoff

## Objetivo
Reorganizar los foros del servidor de produccion de Central Dev: nombres claros, etiquetas obligatorias y un post fijado de normas en cada foro. El servidor real es `Central Dev` (`1485419548571336737`).

## Estado actual
### Funciona
- `apps/mcp-discord/` es una app del monorepo pnpm con 28 tools MCP sobre Discord.
- Perfiles: `--profile test` usa `TEST_DISCORD_TOKEN`, `--profile prod` usa `DISCORD_TOKEN`. El flag `--guild <id>` sobrescribe el guild del `.env`.
- Transporte REST por defecto, sin gateway. El bot y el MCP pueden correr a la vez con el mismo token. `--gateway` existe pero no se ha probado.
- Registrado en CodeBuddy como `discord-prod` (guild real), `discord-tests-guild` y `discord-test`. En Claude como `discord-prod` y `discord-test`, ambos Connected.
- Tools de foro anadidas: `create_forum_post`, `list_forum_posts`, `set_forum_tags`, `require_forum_tags`, `rename_channel`.

### Foros reorganizados (fase 1)
| Foro | Nombre nuevo | Etiquetas | require_tag | Post fijado |
|---|---|---|---|---|
| `1534738048888082492` | `╭・💼portafolio` | 9 | si | `1563981144087728128` |
| `1534738055389380748` | `├・🤝comisiones` | 15 | si | `1563982397731512390` |
| `1534738061643223281` | `├・👥proyectos` | 15 | si | `1563982397803069561` |

- Etiquetas comunes: `Gratis`, `Pago`, `USD`, `Robux`, `Porcentaje`, `Corto`, `Medio`, `Largo`, `Scripter`, `Modelador`, `UI`, `Builder`, `Animador`, `VFX`, `Normas` (solo staff).
- Portafolio usa `Comisionando` / `No comisionando` en vez de `Gratis` / `Pago`.
- Emojis del servidor en etiquetas: `Pago` usa `DINERO`, `USD` usa `paypal`, `Robux` usa `robux`, `Gratis` usa `Gifting_Legend`, `Normas` usa `announcement`, `Comisionando` usa `wot_si`, `No comisionando` usa `wot_no`.
- `set_forum_tags` acepta `string` o `{name, emoji}`; el emoji se resuelve por nombre contra los emojis del guild y cae a `emoji_name` si no existe.

### Pendiente de fase 1
- `marketplace` (`1534738068106510427`): conservar sus 4 etiquetas actuales y sumar `Gratis`, `Pago`, `USD`, `Robux`, `Assets`, `Plugins`, `Normas`.
- `ayuda` (`1534738029850132621`), `tutoriales` (`1541694008898883584`), `recursos` (`1534738074226000023`), `promo-juegos` (`1535045787074035833`): etiquetas y post fijado.

### Fase 2 en curso: moderacion de portafolio
- Portafolio tiene 95 posts. Clasificados por titulo y cuerpo: 15 mal ubicados, 77 se quedan (vitrina u oferta propia).
- Los 15 recibieron aviso publico con mencion, un `Warn` y una fila en `ForumDeleteWarning` con `expiresAt` a 30 minutos. El `sweep` del bot (cada 15 s) los borra solo.
- Reparto: 10 a `proyectos`, 2 a `comisiones`, 3 a `marketplace`.
- Metodo usado: mensaje por REST con el MCP, e insercion directa en Supabase REST (`ForumDeleteWarning` y `Warn`) porque el MCP no puede ejecutar el slash command `/foro-aviso`.
- Informe completo de los 95 posts en `logs/portafolio-audit.json`.

### Sin probar
- `edit_message`, `delete_message`, `create_channel`, `edit_channel`, `delete_channel`, `create_role`, `edit_role`, `delete_role`, `assign_role`, `remove_role`, `timeout_member`, `kick_member`, `ban_member`.
- `--gateway`.

## Modelo de canales aprobado
- `portafolio`: vitrina pasiva. Muestras trabajo terminado. Sin precio ni contratame. Te contactan por DM. Etiqueta `Comisionando` si aceptas encargos.
- `comisiones`: pagas para que alguien haga una tarea puntual.
- `proyectos`: buscas equipo para un proyecto completo o largo plazo.
- `marketplace`: vendes un producto o asset ya hecho.
- Eje de decision: mostrar / pagar por tarea / buscar equipo / vender producto.

## Archivos en vuelo
- Ninguno sin commitear al cerrar.

## Cambios de sesion
- `apps/mcp-discord/` completo: `env.ts`, `discord.ts`, `server.ts`, `index.ts` y `src/tools/{shared,read,messages,channels,roles,moderation,forums}.ts`.
- `package.json` raiz: scripts `mcp:build` y `mcp:start`.
- `C:/Users/Usuario/.codebuddy/.mcp.json`: `discord-test`, `discord-prod` y `discord-tests-guild`.
- `C:/Users/Usuario/.claude.json`: `discord-test` y `discord-prod` via `claude mcp add`.
- Foros de Discord: renombres, etiquetas, flag `REQUIRE_TAG` y posts fijados descritos arriba.

## Intentos fallidos
- `typescript@5.5.0` y `@types/node@24.0.0` no existen como version exacta. Se usaron rangos `^`.
- La validacion de jerarquia bloqueaba toda moderacion porque los 53 roles del guild de pruebas comparten `position=1`. Se anadio deteccion de posiciones planas.
- `get_guild_info` devolvia `member_count: null`; el campo correcto con `with_counts=true` es `approximate_member_count`.
- `flags: 2` en el body de creacion de post de foro se ignora. Hay que hacer `PATCH` despues de crear.
- `require_forum_tags` fallaba con "no tags available that can be set by non-moderators" si se llamaba justo despues de crear las etiquetas. Se anadio reintento de 3 intentos con 500 ms.
- El primer post de portafolio se creo con los saltos de linea colapsados por el escapado del shell. Se corrigio editando el mensaje y construyendo el JSON con `JSON.stringify` desde Node.
- El primer intento de emojis en etiquetas fallo con `invalid_union` porque `emoji` era obligatorio en el objeto. Se marco opcional.

## Notas de verificacion
- Tras cambiar codigo del MCP hay que correr `pnpm mcp:build`.
- Para pruebas manuales, generar el JSONL con `node -e` y `JSON.stringify`, nunca con `printf` y escapes a mano.
- Los logs del MCP van a stderr; stdout es el canal JSON-RPC.
- El `.env` sigue apuntando `DISCORD_GUILD_ID` al guild de pruebas. No se toco porque el bot lo usa para desplegar comandos.

## Siguiente paso
Terminar la fase 1 en los 5 foros restantes, empezando por `marketplace` (conservar sus etiquetas actuales con `merge`).
