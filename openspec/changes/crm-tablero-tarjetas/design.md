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
valida como los demás. "Limpiar filtros" no lo toca. Con `seg = 'cerrados'` se muestra la
lista (los cerrados no tienen tablero). Los números de arriba que filtran ponen `modo: 'lista'`.

### D2. Reglas puras en `lib/crm/cartera-tablero.ts`
- `columnasDelTablero(tipo, conteoTotal)`: las etapas de `etapasDeVista(tipo,'abiertos')` que
  están en `ETAPAS_EMBUDO`.
- `armarTablero(filas, columnas, orden, ahora)` → por columna `{ etapa, total, tarjetas,
  trabados }`: `filas` ya filtradas por `filtrarFilas` (sin el filtro de etapa: el tablero ES
  la etapa), sin trabados ordenadas por `ordenarFilas(orden)`, trabados aparte ordenados del
  que se movió más recientemente al más viejo.
- `llamadasDeLaTarjeta(fila)`: solo Solicitud. Del próximo paso: "Llamada N…" → N−1 hechas;
  "Enviar WhatsApp…" → 3; con último contacto WhatsApp → 3 y WhatsApp marcado; sin contacto → 0.
  Es una lectura de lo que ya hay (sin otra consulta); si no se puede saber, no se muestra.
- `tiempoDeLaTarjeta(fila, ahora)`: Solicitud → "Entró {fechaRelativa}"; las demás → "Último
  contacto {haceCuanto}" o "Sin contacto registrado".
- `numerosDeArriba(filas, tipo, ahora)`: sin primer contacto (`sinPrimerContacto`), llamadas
  vencidas (próximo paso de clase tarea, vencido, título de llamada o WhatsApp), tasaciones hoy
  y mañana, sin asesor (dueño), trabados +30 — sobre TODOS los abiertos sin colegas, sin los
  filtros (como "Lo que está trabado" hoy).

### D3. Pantalla
- `TableroCartera`: desde `md` una fila de columnas de 268 px con scroll horizontal; debajo
  de `md`, pestañas por etapa (botones con `aria-pressed`) y una columna a lo ancho. Cada
  columna pagina de a 20 en su propio estado y despliega sus trabados.
- `TarjetaProceso`: un solo `<Link>` a la ficha (`hrefDeFila`), con el texto de vencimiento de
  `datoProximo` y la rayita de llamadas con `aria-label` ("1 de 3 llamadas").
- `NumerosCartera`: reemplaza a `LoTrabado` en el dueño y se suma en coordinación.
- El orden ("Ordenar por") se muestra también en el tablero.

### D4. Lo que NO cambia
Rutas, datos que trae el servidor, la ficha, la Lista (su retoque es `crm-lista-retoque`),
"Seleccionar/Eliminar" (solo en la Lista) y los permisos.

## Risks / Trade-offs

- `LoTrabado` mostraba hasta cinco nombres por bloque; los números no. Se pierde ese vistazo
  a cambio de una pantalla más liviana (lo aprobó el dueño en la maqueta). Los nombres siguen
  a un toque (filtro en la Lista).
- La cantidad de llamadas sale del próximo paso: si alguien borró la tarea, la tarjeta no
  dice en qué llamada va (no inventa).
- 3.000 filas en memoria: armar el tablero es O(n) por render; se memoiza por filas y filtros.
