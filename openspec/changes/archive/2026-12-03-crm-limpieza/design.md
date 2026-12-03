# Design
- D1. Grupos (puros, `clasificar`), en este orden: copia → GHL → frenado. Quieto = ni cambio de
  etapa, ni contacto registrado, ni tasación, ni nota, ni WhatsApp recibido en más de 30 días, sin tasación ni tarea futura (del
  proceso o de la persona). Cuenta la persona entera, aunque esté cargada dos veces.
  Afuera: clase gratuita, comprador, cerrados, colegas y los "revisados" hace menos de 60 días.
- D2. Copia = solicitud (`request`) de una persona (mismo contacto, teléfono o email) con un
  proceso igual o más nuevo en otra etapa, o una solicitud más nueva. Se queda el más avanzado.
- D3. Dudosos (no se eligen en bloque): GHL con tasación hecha; copia con otra dirección; GHL con contactos registrados; copia cuyo otro proceso está descartado.
- D4. Una función de base por tanda: cada proceso se aplica solo si sigue igual que cuando se
  leyó (etapa y fecha de cambio); si no, se omite y se informa. El servidor recalcula el grupo
  y el destino: del navegador solo toma ids.
- D5. Descartar: `lost`, tareas pendientes a `dismissed`, nota automática en la ficha y `lost_at`
  como estaba, para que la limpieza no cuente como pérdidas del mes. La copia además le pasa al
  destino su mensaje y, si no tenía, su campaña (se copia, no se mueve: el evento "Se registró" la lee).
- D6. Sin Mailchimp: ningún proceso está en su registro (0 filas y el interruptor apagado, 2026-12-03) y cerrar una copia
  sacaría de la secuencia a alguien con otro proceso vivo. El barrido existente se ocupa.
- D8. Meta: el público "CRM · Perdido" se arma por etapa; su sincronización no está programada
  (2026-12-03). Si se programa, una persona con copia cerrada figura también en el de su otro proceso.
- D9. `undo-lost` (ficha, 10 minutos) responde 409 sobre un descarte de Limpieza: no sabría reabrir tareas.
- D7. Deshacer restaura etapa, fechas, tareas, notas y asesor si nadie tocó el proceso después.
