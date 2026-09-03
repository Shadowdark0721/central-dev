# Handoff

## Objetivo
Moderacion por chat exclusiva del dueno (1451323308871254138) con burlas del bot (sticker perro durmiendo 1536246207838425098), anti-ping escalando contra quien mencione al dueno (sticker 1535107751452213308) y gates owner-only burletones en /mod.

## Estado actual
### Funciona
- Compila y esta pusheado: `efed8af` en main. Cadena: `fdfcb32` (feature), `167fb08` (fix dobles), `efed8af` (fix monitor fantasma + frases covert).
- FIX MONITOR FANTASMA (efed8af): "deja hablar a X" decia ok y borraba la fila DB, pero el proceso viejo seguia borrando mensajes porque MessageMonitorService mantiene set en memoria `active` que se carga solo en start() y nunca re-sincroniza. Ahora boot.ts re-carga el set desde la DB cada 60s (setInterval con unref) — el estado fantasma se autodestruye en menos de un minuto. El deploy de este fix tambien limpia el monitor fantasma actual (reload desde DB vacia).
- Frases covert en chat para "no dejes hablar"/"deja hablar": NUNCA dicen "monitor" ni "vigilar". On: pool ("Lo que escriba va directo a la nada", "puede hablar todo lo que quiera, nadie lo va a leer", "escribe para el vacio"). Off: "Ok, lo dejo hablar... por ahora." Errores covert: "Ese ya estaba en la lista. Cero cambios." / "Ese no estaba en la lista. Ya hablaba libre." Las respuestas del slash /monitor siguen tecnicas (es visible solo para owner/FULL).
- Regex de chat mas permisivos: acepta "deja a hablar a X" y "no dejes a hablar a X" (con "a" interpolado).
- FIX DOBLES (167fb08): dedup MessageCreate por message.id y GuildMemberAdd/Remove por guildId:userId (TTL 30s). Anti-ping modo NORMAL solo etiqueta directa en contenido; ESTRICTO (respuestas) via env ANTI_PING_STRICT=true (default false).
- FIX DOBLES (167fb08): el bot respondia doble (dos strikes con "2 minutos" y frases distintas = dos contadores independientes procesando el mismo evento). Agregado:
  - Dedup global en events/index.ts: MessageCreate por message.id (TTL 30s) y GuildMemberAdd/Remove por guildId:userId (TTL 30s), con sweepExpiredNumbers (util/expiry). Mata reenvios del gateway y dobles por doble registro en el mismo proceso. Tambien cubre bienvenidas/despedidas dobles.
  - Anti-ping modo NORMAL: solo cuenta la etiqueta directa `<@OWNER_ID>` en el contenido (regex), NO las respuestas a mensajes del dueno. Modo ESTRICTO (respuestas tambien cuentan) via env `ANTI_PING_STRICT=true` (default false; apps/bot/src/env.ts -> config.antiPingStrict; documentado en .env.example).
- Si vuelve a duplicar tras este fix: hay DOS procesos con el bot vivo (overlap de deploy de Render, o un bot local corriendo con DISCORD_TOKEN de prod sin BOT_PROFILE=test). Revisar logs de Render y procesos locales.
- Nuevo `apps/bot/src/modules/moderation/OwnerChatModerationService.ts` (300+ lineas):
  - Comandos por chat del dueno (etiquetando al bot o empezando con "Central"): `mutea a X` (force mute, duracion opcional `por N min`), `desmutea a X`, `banea a X`, `desbanea a X`, `molesta a X [diciendole <texto>]` (ghost ping), `para/deja de molestar a X`, `no dejes hablar a X` (monitor), `deja hablar a X`. Target por mencion o por nombre (exacto o prefijo). Guardas con humor: target inexistente, bot, el propio dueno.
  - No-dueno que intenta cualquiera de esos verbos por chat: burla publica con frase random (pool de 12, sin repetir la anterior) + sticker 1536246207838425098.
  - Anti-ping: quien mencione al dueno -> 1ra vez advertencia "Spameas y te muteo..."; 2da vez etiqueta + sticker 1535107751452213308 + timeout 2 min; escala 2 x (strikes - 1) min, tope 7 dias. Strikes en memoria por guildId:userId, poda a 512. Bots y dueno exentos.
- `apps/bot/src/commands/moderation.ts`: los 3 gates owner-only (`/mod forcemute|foroforzado|foropurge`) ahora responden con `sendOwnerMock` (publica, con frase random + sticker perro durmiendo) en vez del mensaje aburrido.
- `apps/bot/src/services.ts`: instancia `ownerChatModerationService` con deps inyectadas (moderationService, forcedMuteService, ghostPingService, messageMonitorService) para no duplicar memoria del monitor.
- `apps/bot/src/events/index.ts`: MessageCreate llama `ownerChatModerationService.onMessage(message, client)` primero (import agregado antes de registerEvents).
- Walkthrough del feature: `C:\Users\Usuario\.gemini\antigravity-ide\brain\da0bd441-06f2-42ae-9386-b213446a9cb0\walkthrough.md` (con la regla de codebase-memory MCP, cero lectura manual de codigo).
- Verificado: `pnpm build` limpio (5 paquetes). La fase anterior (`4b5ee23` gate owner-only + `56e204c` docs) ya estaba pusheada.

### No funciona
- Nada conocido. Deploy de Render pendiente de confirmar.

### Sin probar
- TODO en Discord real: burlas de slash y chat, sticker (si el sticker no es del guild donde se usa, el helper cae a texto), comandos por chat del dueno (mutea/desmutea/banea/desbanea/molesta/no dejes hablar), anti-ping (aviso 1, timeout 2 min en la 2da, escala).

## Archivos en vuelo
- Sin cambios sin commitear relevantes (scripts/ sueltos de sesiones viejas siguen sin trackear).

## Cambios de sesion
- apps/bot/src/modules/moderation/OwnerChatModerationService.ts — nuevo servicio completo (burlas, anti-ping, comandos por chat).
- apps/bot/src/services.ts — import + instancia del servicio nuevo.
- apps/bot/src/events/index.ts — hook en MessageCreate + import.
- apps/bot/src/commands/moderation.ts — 3 gates ahora se burlan via sendOwnerMock.
- walkthrough.md (brain antigravity) — spec + reglas para retomar.
- memory.md — seccion nueva del sistema.

## Intentos falidos
- Build 1: falto importar `ownerChatModerationService` en events/index.ts (TS2304 + err implicit any) y el guard `isTextBased()` no excluia PartialGroupDMChannel (sin send). Arreglado con import separado antes de registerEvents y guard `!("send" in channel)`; en el callback del mock hubo que capturar `const channel = message.channel` porque el narrowing no entra en closures.

## Siguiente paso
- Tras el deploy `167fb08`: verificar que las respuestas ya no salgan dobles (si duelen, buscar segundo proceso con el token de prod), que responder a un mensaje del dueno NO cuente como ping, y que etiquetarlo directo si dispare el anti-ping (aviso en la 1ra, timeout 2 min en la 2da).
