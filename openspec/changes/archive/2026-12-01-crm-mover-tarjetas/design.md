# Design

## Context

El tablero (`components/crm/cartera/TableroCartera.tsx`) dibuja columnas por etapa con
tarjetas que son un `<Link>` a la ficha. Los pasos de etapa hoy se hacen en la página del
proceso (`app/(dashboard)/pipeline/[id]/page.tsx`) con: `POST /api/deals` + `from_deal_id`
(coordinar; exige cliente con nombre, teléfono, email, tipo de propiedad, barrio, ambientes y
asesor; manda el email "Tasación agendada"), `PUT /api/deals/[id]` (fecha), `POST
/api/deals/[id]/advance` (etapas; manda los emails de visita realizada y de tasación
entregada; 422 si faltan datos del cliente). El formulario de visita se abre con
`/pipeline/[id]?visita=1`; crear la tasación es `/appraisal/new?dealId=`; coordinar completo
es `/pipeline/new?deal=`. `@dnd-kit/core` ya está instalado (galería de fotos).

Hallazgo: `advance` solo exige `pipeline.advance`, no que el proceso sea visible para quien lo
pide (`canAccessDeal` existe y lo usa `PUT /api/deals/[id]`).

## Decisions

### D1. Reglas puras en `lib/crm/mover-tarjeta.ts`
- `movimiento(desde, hacia)` → `'coordinar' | 'no_realizada' | 'entregar' | 'descartar'`
  (se hacen en la ventana), `'visita' | 'reagendar' | 'seguimiento'` (llevan al proceso), o
  `null` (no se hace).
- `destinos(desde, columnas)`: los movimientos posibles que son columna de la vista, más
  `'descartar'`.
- `faltaParaCoordinar(deal)`: con `validarDatosCliente` (nombre, teléfono, email, nombre ≠
  dirección) y las demás reglas del `POST /api/deals` (dirección, tipo, "otro" con texto,
  barrio, ambientes); devuelve la lista de textos. `coordinarEnVentana(deal)` es falso si es
  clase gratuita, no tiene persona o le falta algo.
- `puedeMover(rol)` = `pipeline.advance`; el selector de asesor solo con `puedeReasignarAsesor`.

### D2. Ruta `advance` (con tests)
1. `puedeCerrarProceso({ id, role, puedeAvanzar: true }, deal)` (la regla de la ficha; deja
   afuera al rol viejo `agent`) → 403 si no.
2. `desde?: EtapaCRM`: si viene y `etapaCRM(deal) !== desde` → 409 `YA_CAMBIO_DE_ETAPA`
   ("El proceso cambió: actualizá el tablero"). No es atómico (lectura y escritura separadas);
   la ventana es de milisegundos y el peor caso es el de hoy.
3. `nota?: string`: se agrega debajo de las notas (`previas + '\n\n' + nota`), como
   `notasParaConvertir`. `notes` (reemplazo) sigue para la página del proceso.

### D3. Ventana `MoverTarjeta`
Un diálogo por movimiento. Al abrir lee el proceso (`GET /api/deals/[id]`): coordinar (qué
falta, precarga), entregar (¿tasación vinculada?). Llamadas: coordinar → `POST /api/deals`
con el MISMO cuerpo que `FormCoordinarTasacion` (`from_deal_id`, `contact_*` del contacto,
datos de la propiedad del proceso); no_realizada / entregar → `advance` con `stage` y `desde`
(sin `notes`); descartar → `advance` con `stage: 'lost'`, `desde` y `nota: "Descartado desde
el tablero: {motivo}"`. 422 → texto y "Completar datos" (`/pipeline/[id]?editContact=1`).
Visita / reagendar / seguimiento / falta para coordinar → enlaces (`?visita=1`,
`/pipeline/[id]`, `/pipeline/new?deal=`). Al terminar bien: aviso (con "Deshacer" tras
descartar, `POST …/undo-lost`) y la cartera se vuelve a pedir.

### D4. Tarjeta y arrastre
La tarjeta pasa a ser un `<div>` con el nombre como `<Link>` que cubre la tarjeta (`::after`),
y al costado, como hermanos, el asa (`aria-hidden`, `tabIndex=-1`: solo puntero) y el botón
"Mover" (menú con los destinos). Un solo link por tarjeta. `DndContext` con `PointerSensor`
(distancia 6 px), sin `KeyboardSensor` (el teclado usa "Mover"); anuncios en español.
Columnas `useDroppable`; al arrastrar aparece "Descartar" fija abajo. `DragOverlay`.

### D5. Quién ve los controles
Asa, "Mover" y Descartar solo con `puedeMover(rol)` y sin "Ver como" a otra persona.

### D6. Fuera de este change
Seguimiento y reagendar en la ventana (crean tarea / piden fecha con su propia lógica en la
página del proceso); volver al tablero después de cargar la visita (hoy sigue a crear la
tasación).

## Risks / Trade-offs

- Coordinar desde la ventana omite el formulario largo solo cuando los datos ya están y pasan
  las mismas validaciones que el servidor; si no, se va al formulario de siempre.
- La recarga tras mover trae toda la cartera (~1 s); se prefirió a un cambio optimista que
  podría mostrar algo que el servidor rechazó.
