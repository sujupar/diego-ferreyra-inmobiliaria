# Design
- D1. Cuáles: abiertos, con tasación, y su contacto sin teléfono ni email. La lista se recalcula siempre.
- D2. El contacto de relleno se borra solo si su nombre tiene números y no aparece en ninguna tabla que
  guarde algo de la persona (procesos, actividad, tasaciones, visitas, registros, video). Si no, queda.
- D6. Las tareas "Actualizar contacto" quedan `dismissed` (nadie llamó). "Ya está cargado" exige una
  persona con teléfono o email; "Es alguien nuevo" rechaza la dirección como nombre. Si el teléfono
  o el email ya son de alguien, se usa esa persona y la pantalla dice su nombre.
- D3. "Sin cliente" usa `crm_limpieza_aplicar` (descartar, motivo "Tasación sin cliente"): queda en
  "Últimas limpiezas" y se deshace desde ahí.
- D4. Asesor obligatorio (asesor o dueño activo); por defecto, quien hizo la tasación.
- D5. Pasos en secuencia, sin transacción: el vínculo va primero; las tareas y el borrado del
  relleno son "mejor esfuerzo" y se informan.
