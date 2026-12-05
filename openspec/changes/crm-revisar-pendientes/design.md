# Diseño

- D1. Población de Paula: `stage='request'` o `scheduled` sin día, creadas antes de `INICIO_REGISTRO_CONTACTOS`,
  sin pruebas de Julián. Las nuevas ya tienen la cadencia de llamadas: no se mezclan.
- D2. Población de asesores: `scheduled` con día anterior a hoy (Argentina). Asesor: solo `assigned_to = él`.
  Dueño y admin: todas, con filtro `?asesor=<id>`.
- D3. Autoguardado: la nota se guarda 800 ms después de dejar de escribir en `crm_revision` (upsert por deal).
  Las decisiones se aplican al tocar "Guardar" en la tarjeta. La nota acompaña la decisión (tarea, nota de descarte
  o notas del proceso).
- D4. Descartar reusa `crm_limpieza_aplicar` (cierra tareas, no cuenta como pérdida del mes, deja nota) y se
  deshace con `crm_limpieza_deshacer` desde la misma tarjeta. "Volver a llamar" crea la tarea de llamada para quien
  revisa y registra `revisado` en Limpieza (60 días fuera de "Frenados").
- D5. "Se hizo la visita" / "Ya la entregué" mueven la etapa SIN emails: son cargas atrasadas; el email al cliente
  con el PDF o el aviso al equipo de hace semanas confundiría. Exigen nombre, teléfono y email (si faltan, la tarjeta
  abre la ventana de siempre `CompletarDatosCliente`).
- D6. Cada escritura confirma que el proceso sigue donde se lo vio (etapa y día); si no, 409 "El proceso cambió".
- D7. `trabadoViejo` cuenta desde max(entrada, 26/11, último contacto, tasación pasada).
