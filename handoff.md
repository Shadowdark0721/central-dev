# Handoff

## Objetivo
Asistente IA del servidor Central Dev: que responda en el chat, clasifique posts de foro y ejecute ordenes de moderacion del dueno. Gemini responde, Cloudflare clasifica.

## Estado actual

### IA: dos endpoints independientes
| Rol | Proveedor | Modelo | Key |
|---|---|---|---|
| Chat | Gemini | `gemini-3.5-flash-lite` | `GEMINI_API_KEY` |
| Clasificador y ordenes | Cloudflare Workers AI | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | `CLOUDFLARE_AI_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` |

- `AiConfig.ts` lee `AI_PROVIDER_CHAT` / `AI_PROVIDER_CLASSIFIER` con fallback a `AI_PROVIDER`. Cada endpoint resuelve su key, su base URL y su modelo por separado.
- Si falta la key del clasificador, cae al proveedor de chat. Nada se rompe por configurar uno solo.
- Cloudflare entra por el endpoint compatible con OpenAI: `/client/v4/accounts/{id}/ai/v1/chat/completions`. No se manda `response_format` (no lo soporta); el JSON se limpia de fences en el cliente.

### Medicion que definio el modelo (8 casos reales del server)
| Modelo | Aciertos | Neuronas/post | Latencia |
|---|---|---|---|
| `llama-3.3-70b-instruct-fp8-fast` | **8/8** | 19,6 | 887 ms |
| `llama-3.1-8b-instruct-fp8-fast` | 5/8 | 3,3 | 482 ms |
| `qwen3-30b-a3b-fp8` | 0/5 (vacio) | 8,0 | 1,4-2,6 s |
| `gpt-oss-20b` | 2/5 (vacio) | 13,4 | 1,4-2,9 s |

- Los dos ultimos son modelos de razonamiento: se comen el `max_tokens` pensando y devuelven contenido vacio.
- El 8b ademas fue inconsistente entre corridas (acerto el caso 1 en una, lo fallo en otra). No sirve para borrar solo.
- Casos usados: venta de modelos 3D, portafolio propio, scripter puntual pagado, tester PAGO para proyecto completo, VFX de cliente, 3 iconos pagados, scripter ofreciendo servicios, equipo buscando builder sin paga.

### Cupos verificados
- Cloudflare: 10.000 neuronas/dia gratis, reset 00:00 UTC. Excedente $0.011 por 1.000. Con el 70b son ~510 clasificaciones diarias gratis.
- El plan Workers Paid de $5 NO agrega neuronas: solo permite pasarse y pagar. Incluye 10M requests/mes de Workers, que es otro producto.
- Gemini: limites por PROYECTO, no por key. Dos keys del mismo proyecto comparten el RPD. Reset a medianoche Pacifico.
- `AI_DAILY_CALL_LIMIT=1200` (freno propio, global). `AI_USER_RATE_PER_MINUTE=4`. Freno de 40 acciones de moderacion por dia.

### Guardrails
- `isOwnerUser` es la unica puerta para moderar. Nadie mas puede ordenar acciones, ni por chat ni por slash.
- El texto del usuario se etiqueta como datos contra prompt injection.
- Toda respuesta del bot sale con `allowedMentions: { parse: [] }`.
- Central no revela proveedor ni modelo y nunca inventa un nombre de modelo o empresa.
- `AI_FORUM_AUTODELETE` sigue en `false`: el clasificador solo loguea. Para que avise y borre hay que ponerlo en `true`.

### Foros (cerrado)
- Fase 1 completa en los 8 foros: nombres, etiquetas, `require_tag` y post de normas fijado.
- Fase 2: 57 avisos enviados. 44 de comisiones a proyectos, 4 de proyectos a comisiones, 2 de proyectos a portafolio.
- Criterio corregido por el usuario: proyectos es reclutar equipo para un proyecto completo aunque haya pago; comisiones es encargo puntual; portafolio es mostrar trabajo propio aunque mencione precios.
- Responder al aviso ya NO cancela el borrado.

## Archivos en vuelo
- Ninguno sin commitear al cerrar.

## Cambios de sesion
- `apps/bot/src/modules/ai/AiConfig.ts`: dos endpoints (`chat`/`classifier`), proveedor `cloudflare`, defaults por proveedor.
- `apps/bot/src/modules/ai/AiClient.ts`: `role` por request, despacho por endpoint, `stripJson` para fences, reintento solo en 429/5xx.
- `apps/bot/src/modules/ai/AiAssistantService.ts`: `enabled` = chat listo, `classifierEnabled` aparte; las ordenes y la clasificacion van por el clasificador.
- `apps/bot/src/modules/ai/ForumClassifierService.ts`: usa `classifierEnabled` y corta si el destino es el mismo foro de origen.
- `.env`: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`, `AI_PROVIDER_CHAT`, `AI_PROVIDER_CLASSIFIER`, `AI_MODEL_CLASSIFIER`, `AI_DAILY_CALL_LIMIT=1200`.

## Intentos fallidos
- OpenCode: `beam-free` y `jev-1.13-free` dan 429 `FreeUsageLimitError`; los pagos dan 402. La cuenta no tiene saldo. Se probaron 5 variantes de formato y endpoint, todas 429: no era el formato.
- `gemini-2.5-flash` da 404 (no disponible para cuentas nuevas). `gemini-3.8-flash` da 503 y tarda hasta 83 s.
- Varias keys de Gemini del mismo proyecto no suman cupo: el limite es por proyecto.
- `qwen3` y `gpt-oss` devuelven vacio con `max_tokens` bajo. Requieren `/no_think` o presupuesto mucho mayor.
- En la prueba con prompt recortado, el 70b devolvio `foro` igual al foro de origen. Se agrego el guard `destinationId === parentId`.

## Notas de verificacion
- Typecheck: `pnpm exec tsc --noEmit -p tsconfig.json` dentro de `apps/bot`.
- Prueba real por el camino del codigo: script temporal con `tsx` que importa `readAiConfig` + `AiClient` y carga `../../.env` con `dotenv`. Se borra despues.
- Los tokens de Cloudflare ya estaban como variables de entorno de Windows (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`). Se copiaron al `.env` sin imprimirlos.

## Siguiente paso
1. Redeploy en Render: ni el cambio de "responder no cancela" ni el modulo de IA estan en produccion.
2. Agregar a Render las variables `GEMINI_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`, `AI_PROVIDER_CHAT`, `AI_PROVIDER_CLASSIFIER`, `AI_MODEL_CHAT`, `AI_MODEL_CLASSIFIER`, `AI_DAILY_CALL_LIMIT`.
3. Decidir si `AI_FORUM_AUTODELETE` pasa a `true` (hoy observa y loguea).
4. Rotar `GEMINI_API_KEY` y `OPENCODE_API_KEY`: se pegaron en el chat.
5. Pedir al usuario el RPD real del proyecto en `https://aistudio.google.com/rate-limit` para ajustar `AI_DAILY_CALL_LIMIT`.
6. Opcional: mover los 5 posts ambiguos que quedaron en su foro (`1549088006307315773`, `1544337391769362505`, `1539742242376257637`, `1546023540631801999`, `1543141998096294038`).
