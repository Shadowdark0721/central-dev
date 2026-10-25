# Handoff

## Objetivo

Asistente IA del servidor Central Dev: responde en el chat con identidad verificada, historial bajo pedido, datos del servidor y stickers; clasifica posts de foro; y ejecuta moderacion solo a quien tenga permiso real. Gemini responde, Cloudflare clasifica.

## Identidades (no mezclar)

| Quien | ID | Que puede |
|---|---|---|
| shadowdark825 (creador) | `1451323308871254138` | Todo: moderar, delegar permisos, resumenes, datos |
| yeicxb (dueño del servidor) | `723669307128807484` | El bot NUNCA lo menciona ni lo etiqueta |

- `SERVER_OWNER_ID` en `IdentityContext.ts` (env `SERVER_OWNER_DISCORD_ID` si hace falta cambiarlo).
- `sanitizeOutgoing` reemplaza su mencion y su nombre por "el dueño" en toda respuesta.
- Si preguntan quien manda, el bot no lo menciona.

## Fase entregada: identidad, permisos y contexto

- **Identidad verificada**: `resolveIdentity` combina `isOwnerUser`, roles `AdminRole`/`StaffRole`/`CloseRole`, `DashboardAccess` y permisos de Discord. El prompt lleva el bloque "Identidad verificada" y la regla de no creerle a quien dice ser staff.
- **Permisos por capacidad** (`AiPermission`): resumir, buscar, tickets, economia, postulaciones, mutea, desmutea, banea, desbanea, molesta, silenciar. El creador tiene todo. Por chat: `central deja a X resumir tickets`, `central quita a X banear`, `central permisos de X`, `central permisos`.
- **Sin memoria pasiva**: se elimino `ConversationMemory`. El historial se lee al momento (`ChannelHistory`): 12 mensajes para chat, hasta 400 con "hoy" para resumenes.
- **Resumenes**: `central resumen`, `central resumi lo de hoy`, `central a quien le das la razon` (cap `resumir`, solo creador o delegados).
- **Busqueda global**: `central busca X` en hasta 12 canales que el que pregunta puede ver, 50 mensajes por canal, 5 coincidencias con link.
- **Datos**: tickets, economia y postulaciones se inyectan solo si el usuario tiene la capacidad y la pregunta parece de ese tema.
- **Mute separado**: `desmutea` distingue mute forzado (fila `ForcedMute`) de timeout nativo de Discord y avisa cual saco.
- **Stickers**: catalogo del guild con notas generadas por vision y cacheadas en `AiStickerNote`; el modelo pide uno con `[[sticker:NOMBRE]]` y el bot lo manda aparte.

## Pendiente: autonomia web (fase siguiente)

- Detectar preguntas abiertas en el chat (sin que lo nombren) y responder con busqueda web y pasos concretos ("click aca, despues aca").
- Si hay imagen, analizarla y guiar sobre esa captura.
- Falta elegir proveedor de busqueda con API key, definir en que canales puede hablar solo, cuantos mensajes por hora y como evitar spam. Sin esas reglas no se implementa.

## Verificacion de esta fase

- `pnpm -r build` y `tsc --noEmit` en apps/bot: limpio.
- Script temporal (borrado) con 35 checks contra SQLite real y mocks de Discord: alias de capacidades, sanitizacion del dueño, identidad, formato de historial, inicio del dia, permisos (otorgar, listar, revocar, cache), datos de tickets/economia/postulaciones con y sin permiso, stickers, y el routing del chat: sin permiso no banea y recibe burla, con permiso ejecuta, `desmutea` saca el timeout nativo y lo reporta, resumen sin permiso se rechaza. Todo PASS.
- Migracion `20261025000000_ai_permissions` aplicada en dev (SQLite `db push`) y en Supabase prod via Management API; tablas `AiPermission` y `AiStickerNote` verificadas.

## Notas de deploy

- `pnpm audit` en cero y 0 alertas de Dependabot desde el commit `4578e46`.
- Render redeploya con cada push a `main`; usar `[skip render]` para commits de solo documentacion.

## Siguiente paso

1. Probar en Discord: `central resumen`, `central deja a <staff> resumir tickets`, `central desmutea a X` con timeout nativo, y que un no-delegado no pueda moderar.
2. Confirmar que los stickers aparecen con nota (se analizan al arrancar; si el modelo de vision falla, no se guardan).
3. Definir proveedor de busqueda y reglas de autonomia para la fase web.
