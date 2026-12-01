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
`movimiento(desde: EtapaCRM, hacia: EtapaCRM | 'descartar')` → `'coordinar' | 'no_realizada'
| 'reagendar' | 'visita' | 'entregar' | 'seguimiento' | 'descartar' | null`, con la tabla de
la spec. `destinos(desde, columnas)` → los destinos permitidos que están en el tablero de esa
vista, más `'descartar'`. `puedeMover(rol)` = `pipeline.advance` (coordinar además pide
`pipeline.schedule`, que tienen los mismos roles hoy: se verifica igual).

### D2. Ventana `MoverTarjeta`
Un solo diálogo (`components/ui/dialog`) con el contenido según el movimiento. Al abrir lee el
proceso (`GET /api/deals/[id]`) cuando hace falta: coordinar (precarga y qué falta), entregar
(¿hay tasación vinculada?), reagendar (fecha actual). Llamadas: coordinar → `POST /api/deals`
con el mismo cuerpo que `FormCoordinarTasacion` y `from_deal_id`; no_realizada / entregar /
seguimiento / descartar → `advance` con `stage` y `notes`; reagendar → `PUT` de fecha y
después `advance` a `scheduled`. Visita y "faltan datos" no llaman a nada: enlaces. Las
respuestas se leen con `leerJson`; el 422 de datos incompletos y cualquier error se muestran
con su texto. Al terminar bien: cierra, aviso "Marcela Ibáñez pasó a Coordinada" y la cartera
se vuelve a pedir (`alReintentar`): la tarjeta aparece en su columna nueva con datos reales,
sin mover nada "en optimista".

### D3. Arrastre
`DndContext` de `@dnd-kit/core` en `TableroCartera` (solo la vista de computadora). Cada
tarjeta tiene un asa (botón con ícono de agarre, `aria-label="Mover a {nombre}"`) que es el
`useDraggable`; el `<Link>` sigue abriendo la ficha. Cada columna es `useDroppable`; al
arrastrar aparece la zona "Descartar". `PointerSensor` con distancia mínima de 6 px y
`KeyboardSensor`. Soltar en un destino permitido abre la ventana; en uno no permitido, aviso
con "Abrir el proceso". `DragOverlay` muestra la tarjeta mientras se arrastra.
El botón "Mover" (en la tarjeta, todas las pantallas) abre un menú con los destinos de D1.

### D4. Ruta `advance`
Después de `requirePermission('pipeline.advance')`, `canAccessDeal(user, id)` → 403 si no.
Con test.

### D5. Quién ve los controles
Asa, "Mover" y zona Descartar solo si `puedeMover(rol)` y no se está mirando "Ver como" a otra
persona (el dueño mirando la vista de un asesor ve, no mueve).

## Risks / Trade-offs

- Coordinar desde la ventana omite el formulario largo cuando los datos ya están: es lo que
  pidió el dueño en la maqueta; si falta algo, se va al formulario de siempre.
- La recarga tras mover trae toda la cartera (~1 s); se prefirió a un cambio optimista que
  podría mostrar algo que el servidor rechazó.
