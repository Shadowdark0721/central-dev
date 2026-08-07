# Handoff

## Objetivo
Migrar el hosting del bot de la cuenta de Render `` a `` usando la `RENDER_API_KEY` del `.env`.

## Estado
- Servicio PROD en la cuenta correcta: `srv-d9qj8a142hec73eeg64g`, URL `https://central-dev-sljc.onrender.com`, deploy `live`, health `{"status":"ok"}` HTTP 200.
- Bot conectado como `Central Dev Resurfaced#5520`, 12 comandos sincronizados en 2 servidores (verificado en logs al arrancar).
- Acceso al repo resuelto: la cuenta GitHub `centraldevresurfaced` es colaborador (push) del repo `ShadowDark696/central-dev`; Render de centraldev clona sin problema (test HTTP 201).
- Env vars en el servicio: `DISCORD_*`, `SUPABASE_*`, `DATABASE_PROVIDER=postgresql`, `DATABASE_URL` (pooler `aws-1-us-west-2`), `PUBLIC_URL=https://central-dev-sljc.onrender.com`, `SESSION_SECRET` (placeholder del `.env`), `PORT=8080`, `START_BOT=true`.
- Monitor UptimeRobot `central-dev-api` (id 803675730) apunta a `https://central-dev-sljc.onrender.com/api/health`.
- Servicio legacy SUSPENDIDO (no borrado): `srv-d9q2jmrm8hqs73drjqsg`, URL `central-dev-jcyi.onrender.com` responde 503 "Service Suspended" por el usuario. Ya no compite por el token de Discord, pero el recurso sigue existiendo en la cuenta de emmanuel.

## Archivos en vuelo
- Scripts temporales en `%TEMP%`: `central-dev-create.mjs`, `central-dev-set-env-vars.mjs`, `central-dev-set-public-url.mjs`, `central-dev-test-public.mjs`, `central-dev-recreate-payload.mjs`, `central-dev-access-test.mjs`. Borrar tras confirmar.

## Intentos fallidos
- POST a `/v1/services` con `envVars` adentro de `serviceDetails`: la API los ignora (van a nivel raiz). Se corrigio seteando env vars con `PUT /v1/services/{id}/env-vars` (reemplazo total).
- `SESSION_SECRET` placeholder del `.env` pasa la validacion de produccion pero conviene reemplazarlo por uno real.
- Pruebas de creacion con repo publico (`central-dev-repo-test`) y de acceso (`central-dev-access-test`) usadas para diagnosticar; ya borradas.

## Siguiente paso
- Borrar definitivamente el servicio legacy `srv-d9q2jmrm8hqs73drjqsg` en la cuenta de emmanuel (hoy solo esta suspendido).
- Opcional: regenerar `SESSION_SECRET` en el nuevo servicio con valor aleatorio real.
- Borrar scripts temporales de `%TEMP%`.
