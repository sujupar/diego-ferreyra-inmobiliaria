# Diseño

- D1. Persona = mismo contacto, o mismo email, o mismo teléfono (últimos 10 dígitos) entre contactos distintos.
- D2. Absorbible = nunca avanzó (sin día, sin coordinación, sin visita, sin tasación) Y (solicitud abierta, o ya
  cerrado como copia por Limpieza / la revisión). Un descarte con motivo de negocio no se toca.
- D3. Queda: el proceso más avanzado de la persona si la dirección es compatible (vacía, de relleno
  "Solicitud de tasación — Nombre", o la misma); si no hay avanzado, la solicitud abierta más VIEJA (primera entrada).
- D4. El que queda hereda `created_at` y la atribución (origin, landing_variant, origin_metadata, meta_*) de la
  primera entrada cuando es más vieja. Las notas del absorbido se agregan con su fecha.
- D5. Se mueven: tasks, contact_activities, deal_stage_history, funnel_lead_submissions, video_bienvenida_enlaces,
  ghl_webhook_log. Se borran del absorbido: crm_limpieza, crm_revision, mailchimp_sync_state (CASCADE igual).
- D6. Deshacer: `crm_fusion` guarda el absorbido entero, el que queda antes del cambio y los ids movidos.
- D7. Landing: `crearContactoYDeal` busca un proceso de tasación abierto del contacto (etapa de request a
  followup, origen distinto de clase_gratuita/comprador, dirección compatible con la regla de D3). Si hay uno —el
  más avanzado; a igual etapa, el más viejo— deja una nota automática en la línea de tiempo, suma el mensaje a las
  notas, completa la dirección si solo tenía la de relleno y devuelve ese id con `reusado: { etapa }`. No se crea
  proceso. Los avisos: se omiten el email "Nueva solicitud" y la tarea de coordinación; el WhatsApp de bienvenida
  solo sale si el proceso sigue en Solicitud (la persona puede estar volviendo porque no le llegó); la conversión a
  Meta y el vínculo con la sesión anónima salen siempre (el registro existió). Solo tasación: la clase gratuita
  sigue creando un proceso por registro. Si la búsqueda falla, se crea un proceso nuevo, como antes.
- D8. Métrica: "Precio tasado promedio por semana" en el Tablero de /metrics (sección de tasación). Sale de las
  tasaciones atadas a un proceso (`deals.appraisal_id`), con `valuation_result.finalValue` en USD, por la fecha de la
  tasación en hora de Buenos Aires, semanas de lunes a domingo. Cada semana muestra cantidad, promedio, más baja y
  más alta (con 1 a 9 tasaciones por semana, una propiedad cara mueve el promedio); total del período y del
  comparado. Sin pruebas de Julián. Solo se leen las rutas del JSON (nunca `select('*')` de appraisals).
