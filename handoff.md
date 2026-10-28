# Handoff

## Objetivo
Que Central entienda ordenes de moderacion por chat sin pedir el nombre completo: desbanear por ID o nombre parcial, mutear y desmutear respondiendo a un mensaje, y reconocer Direccion como staff.

## Estado actual
- Funciona (typecheck de apps/bot limpio): nada probado en Discord todavia.
- Sin probar: todo lo de abajo, falta deploy y prueba real.

## Archivos en vuelo (sin commit)
- apps/bot/src/modules/moderation/OwnerChatModerationService.ts: matchVerb acepta "desmutealo", "desbanealo", "mutea" sin "a" y sin objetivo; nuevo repliedUserId (usa el autor del mensaje respondido, o la primera mencion si el mensaje es del bot); nuevo unbanUser (por ID, mencion, nombre parcial entre baneados o reply); resolveTarget acepta ID crudo y nombre normalizado (sin tildes, corchetes ni emojis) con coincidencia exacta, prefijo y contiene.
- apps/bot/src/modules/ai/AiPermissions.ts: el permiso mutea incluye desmutea y banea incluye desbanea.
- apps/bot/src/modules/ai/IdentityContext.ts: el nombre del rol se normaliza antes de comparar, asi "Direccion de Comunidad" con adornos cuenta como staff.

## Cambios de sesion
- Causa de que Leaxdev no pudiera desmutear: el dueno solo le dio "mutea", y desmutea era un permiso aparte.

## Intentos fallidos
- Los fragmentos del grafo salieron desfasados hasta reindexar en modo fast.

## Siguiente paso unico
Desplegar el bot y probar en el server: "central desmutealo" respondiendo al mensaje de mute, "central desbanea 123..." con ID y "central desbanea a emma".

## Fase 2 (sin commit)
- Causa del ban a EmmaGames: la IA tomo la pregunta "no te gustaria banear a emma?" como orden y resolveTarget eligio al primer miembro cuyo nombre empieza con emma.
- Arreglo: las preguntas y sugerencias no pasan al clasificador, el prompt del clasificador exige imperativo, y la busqueda parcial solo acepta una coincidencia unica.
- Pendiente: desbanear a EmmaGames si fue un error y probar en el server.
