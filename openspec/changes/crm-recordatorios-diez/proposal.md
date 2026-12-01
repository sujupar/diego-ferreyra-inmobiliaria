# Proposal

## Why

Paula, la coordinación, llama de 10 a 14 (dueño, 2026-11-28). Hoy las tareas "todo el día"
avisan en la campanita desde las 9:00, y "Posponer" ofrece "Mañana a las 9:00": una hora antes
de que empiece a trabajar. El aviso llega cuando nadie lo puede atender, y el día empieza con
la campanita ya cargada. El dueño aprobó pasar las dos cosas a las 10:00 (2026-12-01).

## What Changes

- Una tarea "todo el día" avisa en la campanita desde las 10:00 de su día (antes 9:00).
- "Posponer" y "Poner fecha" ofrecen "Mañana a las 10:00" (antes 9:00), y "Elegir día y hora"
  propone 10:00 de entrada.
- "Nueva tarea" dice "Avisa desde las 10:00" para las de todo el día.
- La línea de tiempo, al mostrar una tarea creada sin hora, dice "mañana, todo el día" o "mar 24
  nov, todo el día" en vez de inventarle una hora (hoy dice "9:00").
- No cambia cuándo VENCE una tarea de todo el día (al terminar su día), ni las tareas que ya
  tienen hora, ni la cadencia de llamadas (que ya usa las 10:00).

## Impact

`lib/tareas/agenda.ts` (`HORA_AVISO_TODO_EL_DIA`, `mananaALas9` → `mananaALas10`),
`lib/crm/formato-fecha.ts` (`vencimientoEnHistorial`), `lib/crm/horario-laboral.ts`
(comentario), `components/tareas/HojaPosponer.tsx`, `components/tareas/NuevaTarea.tsx` y sus
pruebas. Sin migraciones ni cambios en la base: el momento de aviso se calcula al leer.
