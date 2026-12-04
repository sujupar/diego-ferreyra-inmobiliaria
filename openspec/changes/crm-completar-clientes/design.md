# Design
- D1. Cuáles: abiertos, con tasación, y su contacto sin teléfono ni email. La lista se recalcula siempre.
- D2. El contacto de relleno se borra solo si no tiene otro proceso, actividad ni tasación ligada.
- D3. "Sin cliente" usa `crm_limpieza_aplicar` (descartar, motivo "Tasación sin cliente"): queda en
  "Últimas limpiezas" y se deshace desde ahí.
- D4. Asesor obligatorio (asesor o dueño activo); por defecto, quien hizo la tasación.
- D5. Pasos en secuencia, sin transacción: el vínculo va primero; las tareas y el borrado del
  relleno son "mejor esfuerzo" y se informan.
