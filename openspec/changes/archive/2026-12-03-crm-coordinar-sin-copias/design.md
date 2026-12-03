# Design
- D1. Se pregunta, no se convierte solo: una persona puede tener dos propiedades.
- D2. Se busca por el contacto (`contact_id`) o, sin él, en TODOS los contactos con ese email o
  teléfono (`phone_norm`), porque hay personas duplicadas. La etapa y el permiso los decide
  `motivoNoConvertir` (la misma regla que convertir): el asesor solo se entera de las suyas.
- D3. El chequeo va antes de crear el contacto. Si la consulta falla, la ruta falla (500) sin
  escribir: es preferible reintentar a duplicar.
- D4. Convertir guarda los datos del formulario en el contacto de la solicitud; por eso la
  ventana muestra el nombre de la persona de cada solicitud antes de elegir.
- D5. `nuevo_proceso` solo vale si es exactamente `true`. Lo escrito nunca se pierde.
