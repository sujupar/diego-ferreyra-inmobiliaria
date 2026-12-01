# Proposal

## Why

La maqueta aprobada (pantalla 2 "Lista") tiene una columna "Llamadas" con en qué llamada va cada
persona, y el proceso de Paula (dueño, 2026-11-28) es justamente ese: tres llamadas y después
WhatsApp. Hoy ni la lista ni la tarjeta del tablero lo dicen. El tablero lo dejó afuera a propósito
(spec "La tarjeta dice qué hacer"): leído del título de la tarea ("Llamada 4 a…") puede mentir. Hay
que contarlo de las llamadas registradas, en el servidor, con la misma regla que usa la cadencia
para decidir la tarea siguiente.

## What Changes

- El servidor lee las llamadas y los WhatsApp registrados (no anulados) de las Solicitudes de la
  vista y cuenta, por proceso, la racha de la cadencia (`estadoCadencia`: llamadas sin atender
  seguidas desde la última atendida, y si en esa racha ya salió el WhatsApp).
- Lista del CRM, vistas de coordinación y del dueño: columna "Llamadas" con tres puntos de llamada y
  uno de WhatsApp (maqueta) y un texto corto: "Sin llamar", "1 de 3", "2 de 3", "3 de 3",
  "WhatsApp", o el resultado de la última llamada si fue atendida ("Agendó", "Número equivocado"…);
  "Sin registro" si es anterior al registro de llamadas. Solo para las Solicitudes; en las demás, "—".
- Tarjeta de la columna Solicitud del tablero: el mismo dato en un renglón ("2 de 3 llamadas sin
  atender").
- Si la lectura de llamadas falla, dice "No se pudo cargar" y aparece el aviso con "Reintentar",
  nunca "Sin llamar".

## Impact

`lib/crm/en-que-llamada.ts` (nuevo, puro), `lib/crm/cartera.ts` (`FilaCartera.llamadas`,
`armarFilasCartera`), `lib/supabase/cartera.ts` (una lectura más en la tanda 2),
`lib/supabase/inicio.ts` (no la pide), `components/crm/cartera/FilaProceso.tsx`, `DatosFila.tsx`,
`TableroCartera.tsx`, `CarteraCRM.tsx` y `textos.ts` (aviso). Sin base ni migraciones; Contactos
no cambia.
