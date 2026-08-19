# Handoff

## Objetivo
Cortar pings fantasma zombies de verdad.

## Estado actual
### Hecho
- `GhostPing` en prod: 0 filas.
- Servicio Render `central-dev` suspendido y despues resumed (proceso nuevo, sin jobs en memoria).
- Fix de disable en `aeac0c6`.

### No funciona
- Sweep de encuestas: falta enum `PollStatus`.
- El usuario dijo que seguia pingueando tras el primer restart. El restart no mato el proceso viejo; por eso suspend.

### Sin probar
- Que el chat dejo de recibir pings tras el suspend/resume.

## Archivos en vuelo
- Ninguno.

## Siguiente paso
Mirar timestamps en Discord. Si pings NUEVOS despues del resume, hay otro proceso con el token.
