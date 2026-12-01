# Proposal

## Why

Segunda parte del CRM con tarjetas (maqueta aprobada por el dueño el 2026-11-28, pantalla 3:
https://claude.ai/artifact/1iMRXkkrmFUdnawM7X2d1E#artboard-Mover). El tablero ya está en
producción (`crm-tablero-tarjetas`); falta pasar un proceso de etapa desde la tarjeta.

## What Changes

- **Arrastrar** una tarjeta a otra columna (computadora) o tocar **"Mover"** en la tarjeta
  (todas las pantallas, también teclado) abre la confirmación de ese paso. Arrastrar NUNCA se
  saltea lo que hoy pide cada paso:
  - Solicitud → Coordinada: día, hora y asesor en la ventana (lo demás se precarga del
    proceso); si faltan datos del cliente o de la propiedad, lleva al formulario completo de
    coordinación.
  - Coordinada → No realizada: confirmar.
  - No realizada → Coordinada: día y hora nuevos.
  - Coordinada → Realizada: lleva a cargar los datos de la visita (el formulario de siempre).
  - Realizada → Entregada: si la tasación ya está creada, confirmar avisando que al cliente le
    llega el email con el PDF; si no, lleva a crear la tasación.
  - Entregada → Seguimiento: confirmar con una nota.
  - Cualquier etapa → **Descartar** (zona al pie del tablero / opción del menú): con el motivo.
  - Cualquier otro movimiento (para atrás, saltear etapas): no se hace; la tarjeta vuelve a su
    lugar y se ofrece abrir el proceso.
- La ruta `POST /api/deals/[id]/advance` pasa a verificar que quien mueve pueda ver ESE
  proceso (hoy solo mira el permiso: un asesor podía mover un proceso ajeno por la red).

## Impact

Código: `lib/crm/mover-tarjeta.ts` (puro), `components/crm/cartera/MoverTarjeta.tsx` (ventanas),
`TableroCartera.tsx` (arrastre con @dnd-kit, botón "Mover", zona Descartar), la ruta `advance`.
Sin base ni rutas nuevas: usa `POST /api/deals` (coordinar), `PUT /api/deals/[id]` (fecha) y
`POST /api/deals/[id]/advance` (etapas), con sus emails de siempre.
