# Design

## D1. El dato: la racha de la cadencia, no el título de la tarea

`enQueLlamada(intentos, anteriorAlRegistro)` (puro, `lib/crm/en-que-llamada.ts`) devuelve
`{ llamadas, sinAtender, whatsapp, ultimoResultado, anteriorAlRegistro }`:
- `sinAtender` y `whatsapp` = `estadoCadencia(intentos)`, la función con la que la cadencia decide
  "Llamada N+1" o "Enviar WhatsApp".
- `ultimoResultado` = resultado de la última llamada no anulada, por cuándo ocurrió.

Puede no coincidir con una tarea ya creada en dos casos conocidos (auditoría 5), que se aceptan:
anular un intento no toca las tareas (spec crm-cadencia-llamadas), y una llamada registrada en otro
proceso de la misma persona, o sin proceso, no cuenta para este (la cadencia tampoco la cuenta). En
ese caso "Último contacto", que es de la persona, puede decir "Llamada · no atendió" y Llamadas "Sin
llamar": son dos datos distintos.

`FilaCartera.llamadas: EnQueLlamada | 'error' | null` (null = no se leyó: vista del asesor, Inicio).
En `FilaComun` es opcional: Contactos no lo tiene.

## D2. La lectura

Solo los ids de las Solicitudes de la vista (con `procesoEnVista` ya aplicado), en tandas de 100
`.in('deal_id', …)` en paralelo, `kind in (call, whatsapp_sent)`, `voided_at is null`. Así la lectura
crece con las Solicitudes abiertas, no con el historial (auditoría 1). Va en la tanda 2, en paralelo
con el último contacto. Falla o tope de filas → `'error'` en todas las filas y `fuentes.llamadas`.

No se lee en la vista del asesor (no tiene columna) ni para el Inicio (`sinLlamadas`: tiene su propia
lectura). Al navegador viaja solo la cuenta de cada fila, nunca las actividades.

## D3. Qué se muestra

`textoLlamadas(e)` (puro) → `{ corto, largo, puntos: 0..3, whatsapp }`. Precedencia:

| Situación | corto | largo |
|---|---|---|
| WhatsApp en la racha, N sin atender | WhatsApp | N llamadas sin atender y WhatsApp enviado |
| WhatsApp después de una atendida | WhatsApp | WhatsApp enviado después de la última llamada (Agendó) |
| WhatsApp sin llamadas | WhatsApp | WhatsApp enviado, sin llamadas |
| más de 3 sin atender | 4 llamadas | 4 llamadas sin atender |
| 1–3 sin atender | 2 de 3 | 2 de 3 llamadas sin atender |
| la última fue atendida | su resultado (Agendó, Volver a llamar, No le interesa, Número equivocado) | Última llamada: … |
| sin intentos, anterior al registro | Sin registro | Anterior al registro de llamadas: no se sabe si se la llamó |
| sin intentos | Sin llamar | Todavía no se la llamó |

No se dice "Atendió": "Número equivocado" no es que atendió la persona, y "Agendó" con la Solicitud
todavía abierta tiene que verse como tal (auditoría 3). Puntos llenos = sin atender (hasta 3); el de
WhatsApp, lleno si salió en la racha. Los puntos son decoración (`aria-hidden`); el largo va en `title`.

## D4. Dónde

- Lista: columna "Llamadas" donde hay columna Asesor (coordinación y dueño), donde la pone la maqueta:
  próximo paso, **llamadas**, último contacto, asesor, entró. 5.5rem.
- Tarjeta del tablero: renglón con los puntos y el largo, solo en Solicitud.
- Celular: renglón rotulado "Llamadas", solo si la fila es Solicitud.
- Si falló: aviso con "Reintentar" arriba de la lista, como el del último contacto y las tareas.

## D5. Ancho

Ocho columnas de datos con el menú abierto (lista de ~736 px). Se mide en la QA; si se parten de
más, el corte a tabla de esa grilla sube a 48rem.

## Fuera

El Inicio ("Sin respuesta tras WhatsApp") cuenta todas las llamadas, atendidas incluidas; la Lista
cuenta la racha. Para la misma persona pueden decir números distintos (auditoría 10). Se deja así: el
Inicio dice "N llamadas" en total, la Lista "N de 3 sin atender".
