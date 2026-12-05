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
- D7. Landing (D-futuro): `crearContactoYDeal` busca un proceso de tasación abierto del contacto; si existe, agrega
  la actividad y devuelve ese id con `reusado: true`; los efectos (aviso al equipo, tarea) no se duplican.
