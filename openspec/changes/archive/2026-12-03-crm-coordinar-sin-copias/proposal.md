# Proposal

## Why
Coordinar desde "Coordinar" del menú (formulario en blanco) encuentra a la persona por email o
teléfono pero abre OTRO proceso aunque ya tenga una solicitud sin coordinar. La solicitud queda
"sin atender" para siempre. Medido el 2026-12-03 (solo lectura): los 10 casos desde el 18/9 son
de ese camino, todos de la coordinación, con la solicitud del embudo en el MISMO contacto; el
último es del 29/11, después de que la ficha ya convertía bien.

## What Changes
- `POST /api/deals` sin `from_deal_id`: antes de escribir nada, busca solicitudes abiertas de esa
  persona que quien coordina pueda convertir. Si hay, responde 409 `SOLICITUD_ABIERTA` con la
  lista y no crea nada, salvo `nuevo_proceso: true`.
- El formulario muestra "Esta persona ya tiene una solicitud" con las solicitudes, y deja
  coordinar esa (`from_deal_id`) o abrir otro proceso porque es otra propiedad.

## Impact
`app/api/deals/route.ts`, `lib/supabase/deals.ts`, `components/pipeline/FormCoordinarTasacion.tsx`.
Sin migraciones ni emails nuevos. Fuera: unir las copias ya creadas, la clase gratuita (se sigue
coordinando como proceso nuevo), `POST /api/deals/manual` (cero casos) y un asesor frente a una
solicitud que no puede ver (no se le revela).
