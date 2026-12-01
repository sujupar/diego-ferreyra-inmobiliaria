# Design

## Context

La cartera (`components/crm/cartera/CarteraCRM.tsx`) recibe del servidor todas las filas
(`FilaCartera`, hasta 3.000) y filtra, agrupa y ordena en memoria (`lib/crm/cartera.ts`).
Los filtros viven en la dirección (`useFiltrosUrl`, `leerFiltrosCartera`). Ya existen las
piezas: `datoProximo` (texto y estado del próximo paso), `hrefDeFila`, `trabadoViejo`,
`ordenarFilas`, `calcularTrabado`, `etapasDeVista`, `contarPorEtapa`. Maqueta aprobada:
pantallas 1 y 4 de https://claude.ai/artifact/1iMRXkkrmFUdnawM7X2d1E.

## Decisions

### D1. `modo` en la dirección
`FiltrosCartera.modo: 'tablero' | 'lista'`, por defecto `'tablero'`; `leerFiltrosCartera` lo
valida (y `NOMBRE_FILTRO` lo nombra). "Limpiar filtros" no lo toca. Se MUESTRA la Lista si
`modo = 'lista'`, o `seg = 'cerrados'`, o hay `etapa` puesta (auditoría 3). El botón
"Tablero / Lista" no se ofrece en Cerrados; elegir Tablero quita la `etapa`. Filtro nuevo
`trabado = 'viejo'` (Trabados +30 días) para que ese número lleve a la Lista.

### D2. Reglas puras en `lib/crm/cartera-tablero.ts`
- `columnasDelTablero(tipo, totales)`: las etapas de `etapasDeVista(tipo,'abiertos', totales)`
  que están en `ETAPAS_EMBUDO`; `fueraDelTablero`: las otras de la vista con su cantidad.
- `armarTablero(filas, columnas, vista, orden, ahora)` → por columna `{ etapa, total,
  tarjetas, trabados }`: `filas` ya filtradas (sin la etapa). Por columna, sin trabados: primero
  lo urgente con los predicados de `agrupar` (exportados, no copiados: auditoría 7) —
  sin primer contacto (de la que más espera), después vencidas (`proximoVencido`; en la
  coordinación solo de clase tarea) — y después el resto con `ordenarFilas(orden)`. Trabados
  (`trabadoViejo`) aparte, del que se movió más recientemente al más viejo.
- `tiempoDeLaTarjeta(fila, ahora)`: Solicitud → "Entró …"; las demás → "Último contacto …" o
  "Sin contacto registrado".
- `numerosDeArriba(filas, vista, fuentes, ahora)` → lista de `{ clave, etiqueta, valor |
  'error', filtro? }` por vista (spec), sobre todos los abiertos sin colegas. Dependen del
  último contacto: sin primer contacto, seguimiento sin movimiento, trabados; de las tareas:
  vencidas, sin nada pendiente. Fuente en error → `'error'` (auditoría 6). Reusan
  `sinPrimerContacto`, `sinAsesor`, `sinMovimiento`, `trabadoViejo` y los predicados de
  `agrupar`; la cuenta de "Llamada o mensaje vencido" es la del grupo de la Lista.
- La rayita de llamadas sale de este change (auditoría 5).

### D3. Pantalla
- `TableroCartera`: desde `md`, columnas de 268 px en una región con `role="region"`,
  `aria-label="Tablero"`, `tabIndex=0` y scroll horizontal; cada columna es una `<section>` con
  `<h2>` (nombre y número) y una `<ul>`. Debajo de `md`, un `role="group"` "Etapas" de botones
  con `aria-pressed` y una columna a lo ancho. Cada columna pagina de a 20 (tarjetas y trabados)
  en su estado. Pie con "En la Lista: …".
- `TarjetaProceso`: un solo `<Link>` (`hrefDeFila`), texto de vencimiento de `datoProximo`.
- `NumerosCartera`: solo en el modo Tablero. En la Lista sigue `LoTrabado` (dueño) como hoy.
- Memoización por `datos.generadoEn` + filtros serializados (auditoría 11).
- `SUBTITULO` de cada vista se revisa para que no nombre lo que no está en pantalla.
- Riesgo para `crm-mover-tarjetas`: la tarjeta entera es un enlace; arrastrar va a necesitar
  un asa o distinguir clic de arrastre.

### D4. Lo que NO cambia
Rutas y datos del servidor, la ficha, la Lista (grupos, "Lo que está trabado", orden, páginas,
"Seleccionar"), permisos.

## Risks / Trade-offs

- En el tablero se ve el número y no los cinco nombres de "Lo que está trabado"; los nombres
  están a un toque (Lista filtrada), y en la Lista el bloque sigue igual.
- "En qué llamada va" (maqueta) queda pendiente hasta contar la racha en el servidor.
- 3.000 filas en memoria: armar el tablero es O(n) por render; se memoiza por filas y filtros.
