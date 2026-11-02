# Handoff

## Objetivo
Moderar los foros con el criterio correcto del dueno: portafolio es el que se ofrece a si mismo, comisiones el que busca contratar y paga, proyectos el que recluta equipo sin paga.

## Estado actual
- Deploy `dep-dbk1qbril8vc73aphm80` en live con commit `322f077`.
- Produccion: `AI_FORUM_AUTODELETE=false`, `AI_FORUM_WARN_ONLY=true`. El bot avisa en el hilo, no borra nada.
- Auditoria estable: 2 pasadas seguidas sobre los 8 foros, 11 correctos y 1 marcado (el real).
- Typecheck de `apps/bot` limpio.

## Archivos en vuelo (sin commit)
- Ninguno del tema foros. Siguen sin commit los scripts sueltos de `scripts/`, `apps/mcp-discord/probe.mjs`, `conversation-discord.txt`, `prisma-engines-6.19.3.tgz` y `AGENTS.md`.

## Cambios de la sesion
- `ForumRubrics.ts`: recuperada `forumIdByName` (el script `auditForums.ts` la importaba y ya no existia, por eso la auditoria fallaba) y reescritas las reglas de portafolio, comisiones y proyectos.
- `AiAssistantService.ts`: el prompt del clasificador decia lo contrario (ofrecer trabajo = comisiones, equipo con paga = proyectos) y ahora lleva ejemplos few-shot.
- `ForumClassifierService.ts`: modo `AI_FORUM_WARN_ONLY` que envia un aviso sin temporizador, sin fila en base de datos y sin borrado.
- `.env.example`: documentado `AI_FORUM_WARN_ONLY=true`.

## Danio encontrado
- `AI_FORUM_AUTODELETE` ya estaba en `true` en Render. `ForumDeleteWarning` tiene 77 avisos en DELETED: 66 el 25 de octubre y 8 en las ultimas 48 horas. El motivo mas repetido es "buscar equipo va en proyectos, no en comisiones" (44 casos), que con la regla nueva son posts correctos borrados. Discord no permite recuperar hilos borrados.

## Intentos fallidos
- Primera reescritura de rubrica dejo 3 falsos positivos; se corrigio agregando la pregunta "quien hace el trabajo" y ejemplos al prompt.

## Siguiente paso unico
- Vigilar unos dias los avisos de `AI_FORUM_WARN_ONLY` en foros: si no hay falsos positivos, recien ahi evaluar `AI_FORUM_AUTODELETE=true`.
