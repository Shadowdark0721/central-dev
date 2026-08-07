# Handoff

## Objetivo
Subir a main el fix de cierre de tickets (+ imagenes default de postulacion pendientes).

## Estado
- Commit `fa4f3c4` en `main`, push a origin OK.
- Render deberia redeploy solo desde main.
- Columnas `applicationReceivedImageUrl` / `applicationWelcomeImageUrl` aplicadas en Supabase (ALTER IF NOT EXISTS).

## Archivos en vuelo
Ninguno (tmp scripts locales sin trackear).

## Intentos fallidos
Ninguno.

## Siguiente paso
Esperar deploy verde en Render. Probar cerrar ticket sin rol Close (debe fallar) y con rol (confirmacion + transcript con cerrado por). Confirmar `closeRoleIds` en dashboard del guild prod.
