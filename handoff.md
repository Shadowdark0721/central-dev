# Handoff

## Objetivo
Moderar los foros con el criterio correcto del dueno: portafolio es el que se ofrece a si mismo; comisiones es trabajo puntual y solo con pago; proyectos es equipo para un proyecto completo o de largo plazo, con paga o sin paga; ayuda es dudas y problemas puntuales gratis o con pago opcional.

## Estado actual
- Deploy en curso para el commit `81d068e`. El anterior (`af2a489`) ya estaba live.
- Produccion: `AI_FORUM_AUTODELETE=false`, `AI_FORUM_WARN_ONLY=true`. El bot avisa en el hilo, no borra nada.
- Auditoria de los 8 foros, ultimas 72 h: 12 clasificados, 12 correctos. Dos pasadas seguidas iguales.
- Typecheck de `apps/bot` limpio.

## Archivos en vuelo (sin commit)
- Ninguno del tema foros. Siguen sin commit los scripts de `scripts/`, `apps/mcp-discord/probe.mjs`, `conversation-discord.txt`, `prisma-engines-6.19.3.tgz` y `AGENTS.md`.

## Cambios de la sesion
- `ForumRubrics.ts`: recuperada `forumIdByName` (el script `auditForums.ts` la importaba y ya no existia, por eso la auditoria fallaba) y reescritas las reglas de portafolio, comisiones, proyectos y ayuda.
- `AiAssistantService.ts`: el prompt del clasificador decia lo contrario (ofrecer trabajo = comisiones, equipo con paga = proyectos) y ahora lleva ejemplos few-shot y la regla de quien hace el trabajo.
- `ForumClassifierService.ts`: modo `AI_FORUM_WARN_ONLY` que envia un aviso sin temporizador, sin fila en base de datos y sin borrado.
- `auditForums.ts`: ahora lista tambien los hilos archivados (`/channels/{foro}/threads/archived/public`, hasta 3 paginas), que antes se saltaba por completo.
- `.env.example`: documentado `AI_FORUM_WARN_ONLY=true`.

## Danio encontrado
- `AI_FORUM_AUTODELETE` ya estaba en `true` en Render. `ForumDeleteWarning` tiene 77 avisos en DELETED: 66 el 25 de octubre y 8 en las ultimas 48 horas. El motivo mas repetido es "buscar equipo va en proyectos, no en comisiones" (44 casos), que con la regla nueva son posts correctos borrados. Discord no permite recuperar hilos borrados.

## Intentos fallidos
- Primera reescritura de rubrica dejo 3 falsos positivos.
- Segunda version dejo `proyectos` solo sin paga, que era al reves de lo que quiere el dueno: proyectos admite paga porque es a largo plazo.
- Se creyo que el clasificador fallaba con el post `1565938268682452992` (animaciones a 50 robux en comisiones). En realidad acertaba: el hilo estaba archivado y `auditForums.ts` solo listaba hilos activos.

## Siguiente paso unico
- Vigilar unos dias los avisos de `AI_FORUM_WARN_ONLY` en foros: si no hay falsos positivos, recien ahi evaluar `AI_FORUM_AUTODELETE=true`.
