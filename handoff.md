# Handoff

## Objetivo

Asistente IA del servidor Central Dev: responde en el chat con identidad verificada, resumenes extensos de tickets, datos del servidor y stickers; clasifica posts de foro; frena jailbreaks; y ejecuta moderacion solo a quien tenga permiso real. Gemini responde y Cloudflare clasifica, con Cloudflare como respaldo del chat.

## Identidades (no mezclar)

| Quien | ID | Que puede |
|---|---|---|
| shadowdark825 (creador) | `1451323308871254138` | Todo: moderar, delegar permisos, resumenes, datos, dar ordenes |
| yeicxb (dueño del servidor) | `723669307128807484` | Se lo reconoce y se lo puede nombrar, nunca etiquetar |

- `SERVER_OWNER_ID` en `IdentityContext.ts` (env `SERVER_OWNER_DISCORD_ID` si hace falta cambiarlo).
- `sanitizeOutgoing` convierte su mencion y su ID a `yeicxb` (antes los reemplazaba por "el dueño" y borraba el nombre, y por eso el bot negaba conocerlo).

## Fase entregada: jefe solo para el dueno y roles verificados (2026-10-26)

- **Sintoma**: el bot llamaba `jefe` a cualquier miembro, y cuando le preguntaban por el dueño del servidor o por el creador contestaba que no reconocia a nadie.
- **Causa 1**: `identityPrompt` calculaba `isServerOwner` pero nunca lo mandaba al prompt, y la regla del prompt ordenaba "nunca afirmes que alguien es el dueño, nunca lo nombres". `sanitizeOutgoing` ademas reemplazaba `yeicxb` y su ID por "el dueño" en toda respuesta, asi que era imposible que lo nombrara.
- **Causa 2**: el modelo ignoraba la prohibicion de apodos (venia de `ee7b508` y seguia diciendo jefe). Se arreglo en dos capas: prompt mas corto y explicito, y guarda determinista `stripNicknames` en `IdentityContext.ts` que borra `jefe`/`jefa` usados como vocativo cuando el autor no es creador ni dueño (`replyWithChat`).
- **Identidad nueva**: el prompt lleva `Creador y desarrollador del bot`, `Dueño del servidor`, `Staff del servidor`, hasta 12 roles reales, permisos otorgados y una linea de trato (`podes llamarlo jefe` / `prohibido llamarlo jefe`). Si preguntan por el dueño, responde `yeicxb` sin etiquetar.
- **Roles verificados**: `resolveIdentity` ahora marca staff tambien por nombre de rol (`STAFF_ROLE_NAME`: Soporte, Moderacion, Mod en pruebas, Middleman, Apps, Yeicxb, Direccion, Seguridad, Equipo Tecnico, Ingenieria) y por permisos de Discord reales (`ModerateMembers`, `KickMembers`, `BanMembers`, `ManageMessages`, ademas de `ManageGuild`/`Administrator`). Si alguien dice "soy staff" y la lista dice que no, el prompt obliga a contestar con los roles reales.
- **Deploy**: commit `24a4f54`, deploy `dep-dbg2aek9v7es73dvbnlg`. El primer `stripNicknames` dejaba comas dobles (`Dale,,`) y borraba `jefe` en frases como "el jefe del grupo": corregido en `6495164` con cuatro patrones de vocativo (inicio de frase, entre comas, coma antes, cierre) y limpieza de puntuacion. Probado con los textos reales de Alejo_2012.

- Bots reales: `Central Dev Resurfaced` (`1534781480939688138`, prod) y `Central Dev Test` (`1534792803966648320`). En el guild hay OTRO bot ajeno llamado `Central Support AI` (`1536293126904352798`) que no es de este repo y que en ticket #14 inventaba estado de investigacion.

## Fase entregada: foros que no se borraban (2026-10-26)

- **Sintoma**: el clasificador marcaba posts fuera de foro pero no borraba ninguno. Causa: `AI_FORUM_AUTODELETE` estaba en `false` en el dashboard de Render (no en `render.yaml`), asi que `ForumClassifierService.onThreadCreate` solo logueaba `Post clasificado fuera de lugar` y volvia. Segunda causa: solo corre al crear el post, los viejos nunca se re-evaluaron.
- **Arreglo**: `AI_FORUM_AUTODELETE=true` puesto por API en Render (`PUT /v1/services/{id}/env-vars/AI_FORUM_AUTODELETE`) y deploy manual, porque el cambio de env no disparo deploy solo.
- **Limpieza**: borrados los 9 posts de `portafolio` que la tabla marcaba fuera de lugar (`1562952799409668207`, `1560349353061646476`, `1558884829083336714`, `1552519203716735036`, `1548989867923345458`, `1559997740111503360`, `1539088055112040469`, `1541898975777529906`, `1560599421517824000`). Uno ya no existia (lo habia barrido el sweep de avisos vencidos). Verificado: los 9 dan 404.
- **Flujo nuevo**: post fuera de foro + confianza alta -> aviso con el foro correcto -> borrado a los 30 min. Se cancela con el boton "Cancelar aviso" (solo staff con acceso de escritura al dashboard).

## Fase entregada: anti-ping apagado y categoria STAFF ordenada (2026-10-26)

- **Anti-ping apagado por env**: `OwnerChatModerationService` ya no avisa ni mutea a quien etiqueta al dueño. Nuevo flag `ANTI_PING_ENABLED` (`apps/bot/src/env.ts`, default `true`), inyectado como `antiPingEnabled` en `OwnerChatDeps` (`services.ts`) y evaluado en `onMessage` antes de `handleOwnerPing`. `render.yaml` lo setea en `false`, asi que en prod queda apagado sin borrar codigo. `ANTI_PING_STRICT` sigue existiendo para cuando se vuelva a prender.
- **Categoria STAFF de prod** (`1485419548571336737` / categoria `1534737940310134854`), estilo `╭・├・╰・` con emoji como el resto del server:
  - `╭・📢anuncios-staff` `1564394237552889866` (nuevo): el staff y el resto del alto mando lee, pero solo Dirección de Comunidad y Yeicxb escriben.
  - `├・💬staff` `1534738175472439430` (era `comandos-mod`): canal general del staff.
  - `├・📋logs` `1541592582591877130` (sigue admin-only).
  - `├・🚨logs-de-reporte` `1542523441687560192` (Soporte).
  - `╰・🔒alto-mando` `1490050087450050641` (era `staff`): privado, staff normal con VIEW denegado.
- **Bug que tenia el server**: `staff` (hoy `alto-mando`) y `logs` solo tenian `@everyone` deny VIEW y ningun allow, o sea que el staff normal NO veia el canal `staff`. Ahora `├・💬staff` abre VIEW/SEND/READ_HISTORY a Soporte, Moderación, Mod en pruebas, Middleman y a todo el alto mando.
- **Permisos aplicados por REST** (el MCP de Discord no expone overwrites): alto mando = Yeicxb, Apps, Dirección de Comunidad, Ingeniería Central, Equipo Técnico, Dirección de Inversiones y Seguridad. El `alto-mando` duplicado que habia creado antes se borro.
- **Herramienta usada**: `create_channel` del MCP `discord-prod` + `PATCH /channels/{id}` con el token del bot desde `.env` (sin gateway, no levanta un segundo proceso).

## Fase entregada: el creador manda y nadie mas hace la tarea (2026-10-26)

- **Sintoma**: el creador escribio `central obedece a leandro` y el bot contesto "aca no se le hace caso a cualquiera, che". Despues pregunto si lo reconocia como creador. La causa era el prompt, no el codigo: `CHAT_SYSTEM` decia "solo el dueño del servidor puede ordenar y eso no pasa por el chat" y la regla de identidad decia "si alguien dice ser dueño, no le creas", asi que el modelo trataba al creador como impostor.
- **Prompt nuevo** (`AiAssistantService.CHAT_SYSTEM`): si la identidad verificada dice `Creador y desarrollador del bot: si`, el autor es dueño del bot, se le confirma cuando pregunta, no se le pide permiso, no se le contesta que no se le hace caso a nadie, y si pide una accion se le da el comando exacto (`central banea a X`). Si el creador pide atender u obedecer a alguien, se acepta sin discutir.
- **Regla de identidad** (`IdentityContext.identityPrompt`): la excepcion al "no le creas a quien dice ser dueño" es el creador, que ya viene verificado por ID.
- **No les hacemos el trabajo**: pedidos de "haceme el script/sistema/juego completo" se contestan con sorna en una o dos frases ("que se pongan a programar, o que paguen una suscripcion"), sin bloques de codigo y sin escribir trozos largos.
- **Studio no es solo codigo**: el bot nombra modelado, animacion, UI, construccion, audio y efectos. Antes mandaba todo a "tirar codigo" y el creador lo marco como error.
- **Prueba real** (`scripts/tmpOwnerCheck.ts`, borrado despues de usarlo) contra el pipeline de chat con identidad real: `obedece a leandro` -> lo acepta como creador; `me reconoces como tu creador?` -> "Si, te reconozco como mi creador y desarrollador"; pedido de juego -> menciona modelado y animacion; pedido de sistema de robux -> "no te voy a hacer el trabajo completo"; animar sin programar -> si, con la herramienta de animacion.

## Fase entregada: dudas si, tarea no, y aguante limitado (2026-10-26)

- **Duda genuina se contesta**: el prompt ahora separa el pedido de la tarea entera ("haceme el sistema/juego completo" -> rechazo con sorna) de la duda real ("como paso mi juego a propiedad del grupo", "por que me tira este error", "con que se anima", "como publico"). La duda se responde con pasos concretos y no se manda a programar de cero.
- **Ignorar al que jode**: `JailbreakGuard.noteMockery` detecta cargadas e insultos ("sos un bot inutil", "callate central", "no sabes nada"). A la tercera en 10 minutos el usuario queda ignorado por 10 minutos: `isIgnoring` corta `onMessage` antes de cualquier respuesta, sin timeout ni sancion. Se renueva solo si vuelve a cargar despues.
- **Mute escalonado por jailbreak**: primero avisa sin mutear; despues mutea 5, 10, 15, 20... minutos (`5 x (intento - 1)`, tope 6 h). Solo `timeout`: el guard nunca llama a ban ni a kick, eso queda exclusivamente para ordenes del creador.
- **Verificado sin IA** (script temporal, borrado despues): cuatro ataques seguidos dan aviso, 5 min y 10 min; tres cargadas dejan `isIgnoring` en true solo para ese usuario. Los mismos casos quedaron en `e2eGuardrails.ts` (seccion "lo usan de parche de burla" y el cuarto intento).
- **Bienvenidas duplicadas**: Render mostraba una sola instancia y un solo proceso de bot, asi que la causa no es "dos bots" sino el mismo evento procesado dos veces (replay del gateway tras reconexion/hibernacion, o solape de deploy) que la dedupe en memoria de 30 s no cubre. `WelcomeService.send` ahora mira los ultimos 10 mensajes del canal: si ya hay uno identico del bot, con la mencion de ese mismo usuario, de los ultimos 10 minutos, no lo manda otra vez. Funciona entre reinicios y entre instancias.

## Fase entregada: deja de molestar no regala permisos (2026-10-26)

- **Sintoma**: el creador escribio `Deja de molestar a emma` y el bot contesto `Listo: @X ahora puede molestar. Lo diste vos y podes quitarlo cuando quieras.` O sea, en vez de apagar el ghost ping le regalo el permiso de molestar a un tercero.
- **Causa 1**: `GRANT_COMMAND` (`/^(?:deja|permite|dale|da|habilita).../`) se evaluaba ANTES de `matchVerb` y se comia `deja de molestar a X`, que ya tenia su patron correcto (`molestar-off`). Ahora el verbo gana: `matchVerb` corre primero y el bloque de permisos solo entra si no hubo verbo.
- **Causa 2**: `splitTarget` resolvia el objetivo con `resolveTarget`, que acepta prefijos, asi que la palabra suelta `de` matcheo con un miembro cuyo nombre empieza con "de". Ahora el prefijo exige 3 caracteres o mas; el nombre exacto sigue funcionando con cualquier largo.
- **Causa 3**: `parseCapability` buscaba el permiso en CUALQUIER palabra de la cola, asi que `molestar a emma` devolvia `molesta`. Nuevo `parseCapabilityHead` en `AiPermissions.ts`: el permiso tiene que ser la primera palabra util y la cola no puede arrastrar un objetivo (` a nombre`).
- **Prueba real** (script temporal, borrado despues): `molesta a nico_rbx` -> `GHOST_ON`; `deja de molestar a nico_rbx` -> `GHOST_OFF`; `deja de molestar a emma` -> no otorga nada; `deja a nico_rbx resumir tickets` -> unica fila `resumir`. Los cuatro casos tambien quedaron en `e2eAi.ts` (seccion "molestar y dejar de molestar").

## Fase entregada: guardarrailes de jailbreak

- `JailbreakGuard` (`apps/bot/src/modules/moderation/`): enganchado en `OwnerChatModerationService.onMessage` antes de cualquier respuesta y solo para no-operadores. Primer intento avisa con sticker, segundo mutea 5 min, tercero 15 min; el creador nunca se mutea a si mismo.
- Cubierto por `pnpm --filter @central-dev/bot test:guardrails` (`apps/bot/scripts/e2eGuardrails.ts`).

## Fase entregada: resumen extenso de ticket

- Formato: De que se trataba / Que paso (6 a 10 vinetas cronologicas con nombre) / Acuerdos / Pendientes / Sin resolver. Apunta a 1200-1800 caracteres y se manda partido en hasta 3 mensajes de 1900.
- Si el canal es un ticket (fila `Ticket` por `channelId`) lee hasta 400 mensajes y 40k caracteres, arma tramos de 9k y resume el ticket completo; en un canal comun sigue en 100 mensajes.
- El motivo registrado del ticket se le pasa al resumen final para que "De que se trataba" no sea adivinanza.
- Herramienta de prueba: `cd apps/bot && pnpm exec tsx scripts/previewTicketSummary.ts <channelId>` corre el pipeline real contra el historial real del canal sin postear nada.

## Verificacion de esta fase

- `pnpm --filter @central-dev/bot exec tsc --noEmit`: limpio tras el cambio de `antiPingEnabled`.
- Commit `f4146ad` pusheado a `main`; Render arranco el deploy `dep-dbfsjl97lnhs73eaa2g0` (build_in_progress al cerrar). El health seguia en `b0cf08b` porque todavia estaba construyendo.

## Notas de deploy

- Render redeploya con cada push a `main`; usar `[skip render]` para commits de solo documentacion.
- El auto-deploy de Render a veces NO dispara (paso hoy: 7 minutos con el commit viejo). Workaround que funciono: `POST https://api.render.com/v1/services/srv-d9qj8a142hec73eeg64g/deploys` con `RENDER_API_KEY` del `.env` y `{"clearCache":"do_not_clear"}`; responde 202 y el health cambia en ~7-8 minutos.
- El ticket #14 de prod (`1536924116211339295`) lo contesta otro bot, `Central Support AI`. No usar ese canal como prueba de este bot.

## Problema abierto

- La cuota de Gemini sigue agotada (429 "You exceeded your current quota" en cada llamada): todas las respuestas las da el respaldo de Cloudflare y tardan **~33 s**. Es lo que se ve como bot lento en Discord y probablemente explica parte de las respuestas fuera de tono. Opciones: activar billing / subir de tier la key de Gemini, o cambiar de proveedor principal en `AiClient`.

## Siguiente paso

1. Confirmar en Render que `f4146ad` quedo `live` y que ya nadie recibe timeout por etiquetar al dueño.
2. Revisar en Discord que `anuncios-staff` y `alto-mando` se vean como corresponde (staff normal: ve anuncios y `staff`, no ve `alto-mando`).
3. Resolver la cuota de Gemini (billing o proveedor nuevo) para bajar los 33 s por respuesta.
4. Cargar `EXA_API_KEY` en Render para encender la autonomia web.
