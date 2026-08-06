# Handoff

## Objetivo

Central Dev: bot de tickets + autoroles + dashboard. En curso: hacer funcionar el flujo real de tickets en el servidor de pruebas (Central Dev Tests) y ajustar las razones del panel. Trabajo de esta tanda: SOLO bot (el usuario pidio no tocar el dashboard).

## Estado actual

### Funciona
- Build verde. Deploy LIVE en Render. Comandos slash registrados en el servidor de pruebas (`ticket`, `autorole`, `setup`).
- `/setup` ejecutado en el servidor: creo categoria `TICKETS` (1534912262928597022), `abrir-ticket` (1534912264006664382), `transcripciones` (1534912264967159959), panel publicado (mensaje 1534912266351415316), razones sembradas.
- Razones del servidor actualizadas en DB de prod: borradas Ayuda API/Frontend/Base de Datos/Despliegue/Accesos/Pago; agregada `Verificacion Dev` (id verifdev0001, rol Dev Verificado 1534775187709493338, categoria VERIFICACION DEV 1534914579371524227 creada via API, emoji 🛡️). Quedaron 5: Soporte General, Reportar Bug, Solicitar Feature, Verificacion Dev, Otro.
- Panel resincronizado via PATCH de la API de Discord con las 5 opciones (emoji incluidos). `DEFAULT_TICKET_REASONS` actualizado igual para servidores futuros.
- Instrumentacion: el handler de interacciones (events/index.ts) ahora captura errores, los loguea con pino y responde efimero con el detalle real (antes: "Error en esta interacción" sin info). Commit `f05ae74`.

### No funciona / pendiente
- ABRIR TICKET fallaba con "Error en esta interaccion". Evidencia: `ticketNumber=0`, 0 tickets, 0 canales ticket-* (el incremento nunca corrio). Panel verificado como nuestro y correcto. No se pudo leer el error real (sin acceso a logs). Con la instrumentacion nueva, el proximo intento muestra el detalle.
- Confirmar si el error persiste tras redeploy y ver el mensaje efimero.
- La `RENDER_API_KEY` del `.env` es de OTRA cuenta ("Central's workspace" tea-d9q0ufugekts73c99m40, sin servicios). El servicio central-dev-jcyi.onrender.com NO es accesible con esa key: no se pueden leer deploys ni logs por API. Los logs del bot se ven solo en el dashboard de Render (usuario). IDs de memory.md para Render son de la cuenta vieja (emmanuel@eia.edu.co).

### Sin probar
- Flujo completo: abrir/cerrar ticket con transcripcion .html/.txt, reaction roles, login del dashboard (usuario esta trabajando el dashboard aparte).

## Archivos en vuelo

- `apps/bot/src/events/index.ts` y `packages/shared/src/defaults.ts` (commit f05ae74, pusheado).
- `.env` (gitignored): `DISCORD_GUILD_ID=1534393063961788476`.

## Cambios de sesion

- Deploy de comandos a la guild via `pnpm run deploy` (apps/bot) + fix del script raiz `bot:deploy` (commit 40defe6).
- Manejo de errores de interacciones + razones nuevas + categoria VERIFICACION DEV + PATCH del panel (commit f05ae74).
- Descubrimiento: el panel y la DB estan sanos; el fallo de open() ocurre ANTES del incremento de ticketNumber (posible falla de DB del pooler o interaccion no procesada; la instrumentacion lo va a revelar).

## Intentos fallidos

- `pnpm bot:deploy` (script raiz) | ERR_PNPM_INVALID_DEPLOY_TARGET | pnpm deploy nativo. Fix: agregar `run`.
- Leer logs/deploys de Render por API | key sin acceso al servicio (cuenta equivocada) | Los logs solo estan en el dashboard de Render.
- Pooler de Supabase desde la red local | P1001 | Puerto 5432/6543 bloqueado; usar Management API (HTTPS).

## Siguiente paso

Esperar a que termine el redeploy del commit f05ae74, reintentar abrir ticket en el panel de `#abrir-ticket` y leer el mensaje efimero (si falla, pegarlo aca). Si no aparece error, el fix era el restart del bot. Revisar tambien logs de Render (dashboard) alrededor de la hora del intento.
