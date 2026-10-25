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

## Fase entregada: autonomia web

- `AutonomyPolicy` decide cuando contesta sin que lo nombren: solo canales de texto (no hilos), mensajes con forma de pregunta, sin mencion a otra persona y sin links. Cooldown por canal (`AI_AUTONOMY_COOLDOWN_MS`, 120 s), tope diario (`AI_AUTONOMY_DAILY_LIMIT`, 40) y switch `AI_AUTONOMY`.
- `WebSearch` usa Exa por REST (`EXA_API_KEY`) con cache de 10 minutos; sin resultados no contesta.
- `answerQuestion` responde con pasos numerados, cita hasta dos links y, si hay imagen, guia sobre la captura.
- Falta la key: hasta que se cargue `EXA_API_KEY` en Render, la autonomia queda apagada (todo lo demas funciona igual).

## Fase entregada: resumenes limpios y sin filtraciones

- **Cupo propio para resumenes**: `summarize` y `opinion` usan `canClassify()` (solo tope diario) en vez de `canCall()` (4 por minuto por usuario). Antes el resumen gastaba el mismo cupo que el chat y moria si ya habias usado la IA ese minuto.
- **Reintento**: una segunda llamada con 1,2 s de espera si la primera falla; recien despues avisa que no pudo.
- **Solo personas**: `readChannelHistory(..., skipBots: true)` en resumen y opinion; los mensajes de bots y comandos no entran al texto ni al conteo.
- **Sin filtrar la cocina**: se prohibe mencionar herramientas internas, MCP, modelos, proveedores, panel, base de datos o configuracion. Ademas `sanitizeOutgoing` borra cualquier frase que nombre `MCP`, `Codebuff`, `Cursor`, `Prisma`, `Supabase`, `Postgres`, `API key`, `.env`, `webhook`, `deploy`, `logs`, `Render`, `Node` o `TypeScript`; si toda la respuesta era de eso, contesta que es interno.
- **Encabezado util**: el resumen dice cuantos mensajes de personas leyo y si es de hoy o del canal/hilo.

## Verificacion de esta fase

- `pnpm -r build` y `tsc --noEmit` en apps/bot: limpio.
- Script temporal (borrado) con 35 checks contra SQLite real y mocks de Discord: alias de capacidades, sanitizacion del dueño, identidad, formato de historial, inicio del dia, permisos (otorgar, listar, revocar, cache), datos de tickets/economia/postulaciones con y sin permiso, stickers, y el routing del chat: sin permiso no banea y recibe burla, con permiso ejecuta, `desmutea` saca el timeout nativo y lo reporta, resumen sin permiso se rechaza. Todo PASS.
- Migracion `20261025000000_ai_permissions` aplicada en dev (SQLite `db push`) y en Supabase prod via Management API; tablas `AiPermission` y `AiStickerNote` verificadas.
- Resumenes: `canClassify()` pasa aunque el usuario ya haya gastado su cupo de chat; `formatHistory(..., true)` deja afuera al bot. `sanitizeOutgoing` sobre 4 casos: frase con `MCP` reemplazada por el aviso de interno, frase con `Prisma` eliminada conservando el resto, `yeicxb` convertido en "el dueño", y una frase normal intacta.
- Render: deploy `78ac2e4` en `live`, `https://central-dev-sljc.onrender.com/api/health` responde 200.

## Notas de deploy

- `pnpm audit` en cero y 0 alertas de Dependabot desde el commit `4578e46`.
- Render redeploya con cada push a `main`; usar `[skip render]` para commits de solo documentacion.

## Siguiente paso

1. Probar en Discord que `central resumen` ya no falle ni hable de MCP, y que responda aunque hayas usado la IA hace un rato.
2. Probar en Discord: `central resumen`, `central deja a <staff> resumir tickets`, `central desmutea a X` con timeout nativo, y que un no-delegado no pueda moderar.
2. Confirmar que los stickers aparecen con nota (se analizan al arrancar; si el modelo de vision falla, no se guardan).
3. Cargar `EXA_API_KEY` en Render (Environment) y en el `.env` local para encender la autonomia; despues probar una pregunta sin nombrar a Central en un canal normal.
4. Si la autonomia molesta en algun canal, bajar `AI_AUTONOMY_DAILY_LIMIT` o apagarla con `AI_AUTONOMY=false`.
