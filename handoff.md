# Handoff

## Objetivo

Asistente IA del servidor Central Dev: responde en el chat con memoria del canal, contexto del servidor y vision de imagenes, clasifica posts de foro y ejecuta ordenes de moderacion del dueno. Gemini responde, Cloudflare clasifica.

## Estado actual

### IA: dos endpoints independientes

| Rol | Proveedor | Modelo | Key |
|---|---|---|---|
| Chat | Gemini | `gemini-3.5-flash-lite` | `GEMINI_API_KEY` |
| Clasificador y ordenes | Cloudflare Workers AI | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | `CLOUDFLARE_AI_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` |

- `AiConfig.ts` lee `AI_PROVIDER_CHAT` / `AI_PROVIDER_CLASSIFIER` con fallback a `AI_PROVIDER`. Cada endpoint resuelve su key, su base URL y su modelo por separado.
- Si falta la key del clasificador, cae al proveedor de chat. Nada se rompe por configurar uno solo.
- Cloudflare entra por el endpoint compatible con OpenAI: `/client/v4/accounts/{id}/ai/v1/chat/completions`. No se manda `response_format` (no lo soporta); el JSON se limpia de fences en el cliente.

### Chat con contexto (completado 2026-10-25)

- Disparador universal (`OwnerChatModerationService.onMessage`): la palabra `central` en cualquier parte de la frase, mencion al bot, o respuesta a un mensaje del bot. `isAddressed` cae a `fetchReference` cuando Discord no resuelve `repliedUser`.
- Memoria por canal: `ConversationMemory` (RAM, 12 turnos por canal, TTL 45 min, tope 300 canales) se alimenta con cada mensaje del guild en `onMessage` y el chat recibe los ultimos turnos sin el mensaje actual.
- Contexto de servidor: `buildServerContext` manda nombre, cantidad de miembros, hasta 25 canales y el canal actual.
- Vision: `collectImages` descarga hasta 2 adjuntos de imagen de menos de 3 MB; `AiClient` los manda como `inlineData` (Gemini) o `image_url` con data URL (OpenAI-compatible).
- Busqueda: `central busca <texto>` responde con hasta 3 coincidencias de los ultimos 100 mensajes del canal (ignora bots, incluye link) sin gastar llamada de IA.
- Todo sigue saliendo con `allowedMentions: { parse: [] }`; la moderacion sigue siendo solo del dueno.

### Dependencias y advisories (2026-10-25)

- Dependabot tenia 58 alertas abiertas (27 altas) en 9 paquetes: zod, fastify, fast-uri, undici, brace-expansion, @fastify/busboy, source-map-js, vite y @modelcontextprotocol/sdk.
- Directas: `zod` 4.6.6 en api/shared/mcp-discord (la rama 3 no tiene parche), `vite` 7.3.7 en web, `@modelcontextprotocol/sdk` 1.32.0 en mcp-discord.
- Overrides del root: `fastify` 5.12.7, `@fastify/busboy` 3.2.2, `brace-expansion` 5.0.12, `fast-uri` ramas 3 y 4, `source-map-js` 1.2.2, `undici` 6.29.1.
- Resultado: `pnpm audit` sin vulnerabilidades y 0 alertas abiertas en Dependabot. `pnpm -r build` pasa en los 6 proyectos.

### Limites conocidos

- La memoria es por proceso: se pierde en cada reinicio o redeploy.
- La busqueda es por canal, no global: el endpoint de busqueda de Discord solo acepta token de usuario.
- El clasificador de foros no ve imagenes; solo texto (titulo + mensajes del dueno del post).
- El plan free de Render duerme el servicio: el primer mensaje tras inactividad tarda.

### Cupos y guardrails

- Cloudflare: 10.000 neuronas/dia gratis (reset 00:00 UTC), ~510 clasificaciones diarias con el 70b. El plan Workers Paid de $5 no agrega neuronas.
- Gemini: limites por PROYECTO, no por key.
- `AI_DAILY_CALL_LIMIT=1200` (freno propio, global). `AI_USER_RATE_PER_MINUTE=4`. Freno de 40 acciones de moderacion por dia.
- `AI_FORUM_AUTODELETE` sigue en `false`: el clasificador solo loguea.

## Archivos en vuelo

- Ninguno sin commitear al cerrar: `apps/bot/src/modules/ai/AiClient.ts`, `AiAssistantService.ts`, `ConversationMemory.ts`, `ServerContext.ts` y `apps/bot/src/modules/moderation/OwnerChatModerationService.ts` van en el commit de esta fase.

## Intentos fallidos

- OpenCode: `beam-free` y `jev-1.13-free` dan 429 `FreeUsageLimitError`; los pagos dan 402.
- `gemini-2.5-flash` da 404 (no disponible para cuentas nuevas). `gemini-3.8-flash` da 503 y tarda hasta 83 s.
- `qwen3` y `gpt-oss` devuelven vacio con `max_tokens` bajo: son modelos de razonamiento.
- Dos keys de Gemini del mismo proyecto no suman cupo.
- Busqueda global de Discord con token de bot: imposible, el endpoint exige token de usuario.

## Notas de verificacion

- Typecheck: `pnpm exec tsc --noEmit -p tsconfig.json` dentro de `apps/bot`. Limpio.
- Prueba offline con servidor HTTP local falso y `DOTENV_CONFIG_PATH=../../.env` (36 checks, todos PASS, script temporal ya borrado): payload de imagenes en Gemini y OpenAI-compatible, `collectImages` (filtra no-imagenes y valida base64), memoria (tope por canal, descarte del mas viejo, vacios), contexto de servidor, busqueda reciente (ignora bots, sin coincidencias, terminos cortos), prompt con servidor + historial + autor + imagen, chat con solo adjuntos, chat vacio, disparador por palabra en medio de la frase / mencion / respuesta, busqueda sin gastar IA y burla a quien no es dueno.
- Falta la prueba en Discord real: confirmar que responde a "che central ..." y a una imagen en el server de pruebas.

## Siguiente paso

1. Probar en Central Dev Tests (`BOT_PROFILE=test`) o en prod: frase con `central` en medio, respuesta a un mensaje del bot, imagen adjunta y `central busca <texto>`.
2. Push hecho: `4c93ad2` (asistente con contexto) y `4578e46` (advisories). Render quedo `live` con `4578e46` y `/api/health` responde 200; el dashboard sirve HTML y las rutas con sesion devuelven 401 sin cookie.
3. Rotar `GEMINI_API_KEY` y `OPENCODE_API_KEY`: se pegaron en el chat en una sesion anterior.
4. Decidir si `AI_FORUM_AUTODELETE` pasa a `true`.
5. Pedir el RPD real del proyecto en `https://aistudio.google.com/rate-limit` para ajustar `AI_DAILY_CALL_LIMIT`.
