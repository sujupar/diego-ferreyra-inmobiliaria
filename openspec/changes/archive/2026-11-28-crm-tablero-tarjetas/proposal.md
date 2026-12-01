# Proposal

## Why

El dueño (2026-11-28): "para que el CRM sea un CRM, debemos tener la parte visual de las
tarjetas", y la lista "no se ve como un CRM top". La maqueta con tablero de tarjetas se aprobó
el 2026-11-28: https://claude.ai/artifact/1iMRXkkrmFUdnawM7X2d1E (pantallas 1, 2 y 4).

Se entrega en tres changes, uno por vez: este (el tablero), `crm-mover-tarjetas` (arrastrar
a otra etapa, pantalla 3 de la maqueta) y `crm-lista-retoque` (pantalla 2).

## What Changes

- **Tablero** en `/crm`, abierto por defecto, con botón "Tablero / Lista" (`?modo=lista`).
  Una columna por etapa del embudo que ve cada rol: coordinación Solicitud, Coordinada y No
  realizada; asesor las suyas del embudo; dueño y admin las seis (Solicitud, Coordinada, No
  realizada, Realizada, Entregada, Seguimiento). Clase gratuita, Comprador y los cerrados
  siguen en la Lista.
- **Tarjeta**: iniciales, nombre, propiedad, próximo paso con su vencimiento (rojo si venció),
  en qué llamada va (de 3, más el WhatsApp) cuando es una solicitud, un dato de tiempo, origen
  y asesor. Toda la tarjeta abre la ficha, como la fila de hoy.
- En cada columna, los más nuevos arriba (el orden elegido), 20 por vez con "Ver N más", y
  los trabados de más de 30 días plegados al pie ("Trabados +30 días · N").
- **Números de arriba** (dueño y coordinación) en lugar del bloque "Lo que está trabado": Sin
  primer contacto, Llamadas vencidas, Tasaciones hoy y mañana, Sin asesor (dueño) y Trabados
  +30 días. Los que filtran llevan a la Lista con ese filtro.
- **Celular**: una pestaña por etapa con su cantidad; se ve una columna por vez.
- Los filtros de siempre (buscar, asesor, origen, entró, colegas, "Ver como") valen igual en
  el tablero. Sin arrastrar todavía: llega en `crm-mover-tarjetas`.

## Impact

Código: `lib/crm/cartera-tablero.ts` (puro), `lib/crm/cartera-url.ts` (`modo`),
`components/crm/cartera/` (TableroCartera, TarjetaProceso, NumerosCartera, CarteraCRM). Sin
base ni rutas nuevas: el tablero agrupa en memoria lo que la cartera ya trae.
