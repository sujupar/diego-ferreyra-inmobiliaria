# Proposal

## Why

Segunda parte del CRM con tarjetas (maqueta aprobada por el dueño el 2026-11-28, pantalla 3:
https://claude.ai/artifact/1iMRXkkrmFUdnawM7X2d1E#artboard-Mover). El tablero ya está en
producción (`crm-tablero-tarjetas`); falta pasar un proceso de etapa desde la tarjeta.

## What Changes

- **Arrastrar** una tarjeta a otra columna (computadora, desde un asa) o tocar **"Mover"**
  (todas las pantallas, también teclado). Arrastrar NUNCA se saltea lo que hoy pide cada paso
  (auditoría de artefactos): solo se hacen en la ventana los pasos simples, el resto lleva al
  lugar donde se hacen hoy:
  - Solicitud → Coordinada: día, hora (y asesor si quien mueve puede asignarlo) en la ventana,
    solo si el proceso tiene todo lo que exige coordinar; si falta algo, o es una clase
    gratuita, o no tiene persona, lleva al formulario completo de coordinación.
  - Coordinada → No realizada: confirmar.
  - Realizada → Entregada: si la tasación ya está creada, confirmar avisando que al cliente le
    llega el email con el PDF; si no, lleva a crear la tasación.
  - Cualquier etapa → **Descartar**: con el motivo, que se AGREGA a las notas (no las pisa), y
    "Deshacer" en el aviso.
  - Coordinada → Realizada (datos de la visita), No realizada → Coordinada (reagendar) y
    Entregada → Seguimiento (crea la tarea de seguimiento): llevan al proceso, donde se hacen
    con su formulario de siempre.
  - Para atrás o salteando etapas: no se hace; la tarjeta vuelve y se ofrece abrir el proceso.
- `POST /api/deals/[id]/advance`: (a) solo quien puede tocar ESE proceso (misma regla que
  cerrarlo desde la ficha); (b) `desde` opcional: si el proceso ya no está en esa etapa,
  409 "El proceso cambió"; (c) `nota` opcional que se agrega debajo de las notas.

## Impact

Código: `lib/crm/mover-tarjeta.ts` (puro), `components/crm/cartera/MoverTarjeta.tsx` (ventanas),
`TableroCartera.tsx` (arrastre con @dnd-kit, botón "Mover", zona Descartar), la ruta `advance`.
Sin base: usa `POST /api/deals` (coordinar), `POST /api/deals/[id]/advance` (etapas) y
`POST /api/deals/[id]/undo-lost` (deshacer), con sus emails de siempre.
