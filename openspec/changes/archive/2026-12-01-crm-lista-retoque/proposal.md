# Proposal

## Why

El dueño aprobó la maqueta del CRM (2026-11-28, pantalla 2 "Lista"). El tablero y mover tarjetas
ya están en producción; falta acercar la Lista a esa pantalla. Hoy la lista:

- muestra la etapa como un chip gris igual para todas, cuando el tablero ya identifica cada etapa
  por su color;
- pone "Último contacto" antes que "Próximo paso", cuando lo que se mira primero es qué hay que hacer;
- no dice cuándo entró cada proceso, aunque el orden por defecto es "Más nuevos primero" (los
  grupos urgentes y Cerrados tienen su propio orden);
- en 359 de los 502 procesos abiertos (consulta del 2026-12-01 sobre `deals.property_address`,
  abiertos = etapa distinta de `lost` y `captured`) repite el nombre debajo del nombre ("Diego" →
  "Solicitud de tasación — Diego", "[Importado GHL] Carla"): es el texto provisorio que se guarda
  como dirección cuando la persona no dejó una.

## What Changes

- La etapa en la fila va como punto del color de su columna del tablero y el nombre, sin chip.
  Las etapas que no son columna del tablero (captada, descartado, clase gratuita, comprador) van
  con punto gris. El nombre siempre está escrito.
- Orden de columnas: persona y propiedad, etapa, próximo paso, último contacto, asesor.
- Columna nueva "Entró" en el CRM (no en Contactos): "hoy 10:12", "ayer 18:40", "hace 3 días",
  "12 nov", "3 mar 2025"; la fecha y hora exactas al pasar el mouse. En el celular va rotulada.
- El renglón de abajo del nombre no muestra una dirección provisoria y el buscador no encuentra
  por ella (buscar "tasación" traía a cientos de personas sin decir por qué); si no queda nada que
  decir de la propiedad, dice el origen ("Embudo", "Histórico"…).
- La tarjeta del tablero dice "Entró" con el mismo formato que la lista ("Entró hoy 9:05", como ya
  pedía su escenario; hoy decía "Entró hace 2 h").

**Fuera de este change:** la columna "Llamadas" de la maqueta (en qué llamada va cada persona)
necesita contar la racha de llamadas en el servidor; va en el change siguiente, junto con el mismo
dato en las tarjetas del tablero. Leído del título de la tarea puede mentir ("4 de 3").

## Impact

`lib/crm/color-etapa.ts` y `lib/crm/direccion-real.ts` (nuevos), `lib/crm/cartera-pantalla.ts`
(subtítulo), `lib/crm/cartera.ts` (buscador), `lib/crm/cartera-tablero.ts` y `lib/crm/formato-fecha.ts`
(`cuandoEntro`), `components/crm/ui/PuntoEtapa.tsx` (nuevo), `components/crm/cartera/FilaProceso.tsx`, `GrupoCartera.tsx`, `TableroCartera.tsx`
(el color sale a un módulo compartido), `components/crm/ui/`. Sin base, sin rutas, sin permisos.
