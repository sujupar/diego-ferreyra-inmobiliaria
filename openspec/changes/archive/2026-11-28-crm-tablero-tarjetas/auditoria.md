# Auditoría

## Artefactos (1.3, 2026-11-28)

| # | Sev. | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Alta | Diez requisitos de `crm-cartera` describen la lista y quedarían contradichos | La Lista no cambia; MODIFIED de «Cada rol abre el CRM…» (abre en el Tablero; lo demás es del modo Lista) |
| 2 | Alta | `crm-sistema-diseno`: barra de etapas, pie, fila | MODIFIED de «Barra de etapas» (no se muestra en el tablero); la tarjeta no es una "lista de procesos"; paginación por columna en el spec |
| 3 | Alta | Filtro de etapa en el tablero | Con etapa puesta se muestra la Lista; el tablero no ofrece etapa ni barra; "Tablero" la quita |
| 4 | Alta | Se perdía la urgencia de la coordinación y del asesor | Lo urgente primero en cada columna (predicados de `agrupar`); números por vista, también el asesor |
| 5 | Alta | "En qué llamada va" leído del título miente | Fuera de este change; vuelve con la racha contada en el servidor |
| 6 | Alta | Ceros falsos si falla una fuente | "No se pudo contar" + aviso de tope |
| 7 | Media | Vencidas distintas de la Lista; números sin filtro; sin-movimiento perdido | Mismos predicados; filtro nuevo `trabado=viejo`; "Seguimiento sin movimiento" en los números del dueño |
| 8 | Media | "Ver como" y Cerrados | Números de la vista mirada; Cerrados sin tablero ni botón |
| 9 | Media | Lo que no tiene columna | Pie "En la Lista: Clase gratuita N · Comprador N" |
| 10 | Media | Accesibilidad | Región con foco, `section`+`h2`+`ul`, grupo de botones con `aria-pressed`, 44 px |
| 11 | Baja | Rendimiento | Memo por `generadoEn` + filtros; trabados paginados de a 20 |
| 12 | Media | Tests que se rompen | Tarea 3.2; `LoTrabado` sigue en uso (Lista) |

## Revisión de código (4.2)

| # | Sev. | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Alta | Sin memoización: tablero, números y grupos en cada render; `trabadoViejo` repetido | `useMemo` por clave (datos+filtros; números solo datos); `agrupar` solo en la Lista; una pasada de `trabadoViejo` en `armarTablero` |
| 2 | Media | Números de vencidas/pendientes contaban trabados plegados | Excluyen los trabados, con test |
| 3 | Media-baja | "Llamada o mensaje vencido" inflado si falla el último contacto | Depende también de esa fuente, con test |
| 4 | Media | `aria-label` de la tarjeta tapaba el próximo paso | Sin `aria-label`: el nombre accesible es toda la tarjeta |
| 5 | Baja-media | El refresco de 5 min plegaba lo desplegado | La paginación se reinicia solo con los filtros |
| 6 | Baja | Texto "Ver N más" distinto del spec | Spec alineado: "Ver 20 más · quedan N" |
| 7 | Baja | Celular y computadora montados a la vez | Aceptado: uno está oculto con `display:none`; se revisa si el QA muestra lentitud |
| 8 | Baja | Pestaña elegida queda al cambiar de vista | Aceptado: cae a la primera si no existe |

## QA en la vista previa (4.3, deploy-preview-110, solo lectura)

- Admin, coordinación y asesor (cuenta de QA, sin procesos) a 1280, 1024 y 390 px: sin desborde, 0 errores de consola.
- Admin: seis columnas; números Sin primer contacto 3 · Sin asesor 113 · Seguimiento sin movimiento 0 · Tasaciones 0 · Trabados 462; pie "En la Lista: Clase gratuita 138 · Comprador 6". Coordinación: tres columnas y sus cuatro números. Asesor sin procesos: el vacío de siempre.
- Hallazgo: la etiqueta de origen y el asesor se partían en tarjetas angostas ("Embu/do") → no se parten; el pie de la tarjeta baja de renglón.
- Dato real para el dueño: casi todo Entregada y Seguimiento está trabado (+30 días sin contacto registrado), así que esas columnas muestran solo "Trabados +30 días · N".
- `?modo=lista`: la Lista de siempre, con "Lo que está trabado" y el filtro de etapa.
