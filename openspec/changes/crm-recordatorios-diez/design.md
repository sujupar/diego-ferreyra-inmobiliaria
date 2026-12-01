# Design

## D1. Una sola constante para "todo el día"

`HORA_AVISO_TODO_EL_DIA` (agenda.ts) pasa a `'10:00'` y es la única fuente: la campanita
(`momentoDeAviso`), Posponer y el texto de "Nueva tarea" la leen de ahí en vez de tener
"9:00" escrito. Así un próximo cambio de hora se hace en un solo lugar.

La línea de tiempo (`vencimientoEnHistorial`) NO la usa: a una tarea sin hora le inventaba
"9:00", y con el cambio le habría movido la hora a las tareas viejas. Dice "todo el día"
(auditoría 1.2). Así `lib/crm/formato-fecha` tampoco depende de `lib/tareas` (auditoría 1.3).

No se iguala a `HORARIO_LABORAL.inicio` aunque hoy valgan lo mismo: son dos decisiones del
dueño distintas (cuándo trabaja la coordinación / cuándo suena un recordatorio de cualquier
persona, también de asesores y del dueño). Se deja el comentario que lo explica.

## D2. "Mañana a las 10:00"

`mananaALas9` se renombra `mananaALas10` y devuelve `HORA_AVISO_TODO_EL_DIA`. Sigue siendo el
día siguiente de CALENDARIO (no el hábil): es lo que dice la opción. El campo de hora de
"Elegir día y hora" arranca en la misma constante.

## D3. Tareas ya creadas

No hay nada guardado que migrar: las tareas de todo el día no tienen hora en la base, y el
momento de aviso se calcula al leer. Las pospuestas antes de este cambio a "mañana 9:00" sí
tienen la hora guardada y siguen sonando a las 9:00 (es la hora que se eligió).

Si se publica entre las 9:00 y las 10:00 de un día, las tareas de todo el día de ese día que
ya sonaban se van de la campanita hasta las 10 (auditoría 3.2). Se publica fuera de esa franja.

El escenario "Antes de las 9" de la spec de avisos se conserva (sigue siendo cierto; la
herramienta no deja renombrar un escenario) y se suma "Antes de las 10".

## D4. Fuera de alcance

- La hora por defecto del seguimiento en la ficha del proceso (`pipeline/[id]`, 9:00): es una
  hora que la persona ve y cambia en el formulario, no un recordatorio implícito.
- La franja de visitas del agente de IA (9 a 19).
