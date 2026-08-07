# Handoff

## Objetivo
Arreglar conversion de tickets categoria "Otro" a postulacion que fallaba con unique constraint `(guildId, reasonId, cycle, number)`.

## Estado
- Causa: `convertByChannel` cambiaba `reasonId` a la razon de postulacion pero reutilizaba el `number`/`cycle` del ticket original. Si ya existia una postulacion con ese numero en el mismo ciclo, Prisma explotaba. "Soporte general" a veces pasaba por suerte (sin colision de numero).
- Fix en `apps/bot/src/modules/applications/ApplicationService.ts`: al convertir a otra razon, reasigna `number`/`cycle` con el mismo contador de `TicketService.open`, en transaccion con el create de `Application`. Mensaje de error amigable si falla.
- Commit `345ddec` pusheado a `main`. Deploy `dep-d9qkskjtqb8s73b1ub2g` **live** en `https://central-dev-sljc.onrender.com`, health OK.
- Typecheck bot OK.

## Archivos en vuelo
- Untracked (no tocar / no commitear): `apps/bot/scripts/.tmp_patch_convert_menu.mjs`, `apps/bot/scripts/.tmp_seed_images.mjs`.

## Intentos fallidos
- Ninguno en este fix.

## Siguiente paso
- Esperar deploy live en Render y reintentar "Convertir a postulacion" en un ticket "Otro".
- Borrar los `.tmp_*.mjs` untracked cuando se confirme.
- MCP sin auth al inicio: Notion, Vercel, Figma, Cloudflare builds, UptimeRobot, Supabase-selfbot (no bloquean este fix).
