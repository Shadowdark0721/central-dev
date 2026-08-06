# Handoff

## Objetivo
Republicar panel de tickets con Postulacion a staff + boton dashboard (sin tocar canales/categorias).

## Estado
- YA hecho en Discord prod: mensaje nuevo con 6 razones (Postulacion encima de Otro). Mensaje viejo borrado.
- Codigo: `POST /panel/republish`, botones "Actualizar panel" / "Republicar mensaje" en Config general, y "Actualizar panel en Discord" en Razones.
- Pendiente push/deploy del boton dashboard.

## Archivos en vuelo
- `PanelService.republish`, `sync.ts`, `routes/panel.ts`, `ConfigPage.tsx`

## Intentos fallidos
Ninguno en el republish REST (OK).

## Siguiente paso
Push main; usuario verifica select en Discord; usa botones del dashboard la proxima vez.
