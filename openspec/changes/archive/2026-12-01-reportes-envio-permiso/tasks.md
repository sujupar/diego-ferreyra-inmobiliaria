# Tasks

- [x] 1.1 La ruta usa `accesoMetricas` antes de leer el cuerpo
- [x] 1.2 Validar `dateFrom`/`dateTo` (`lib/marketing/fechas-reporte.ts`) y que el cuerpo sea un objeto
- [x] 1.4 El botón dice a cuántos destinatarios salió; el middleware prueba el 401 de la ruta
- [x] 1.3 Pruebas: 401, 403 por rol (coordinador, asesor, abogado), 400 tipo/fechas, admin/dueño envían; nunca se llama a `sendFunnelReport` sin permiso
- [x] 2.1 vitest + tsc
- [x] 2.2 QA en la vista previa: coordinación y asesor reciben 403 sin envío (registro de reportes sin filas nuevas); admin ve el botón (sin tocarlo: mandaría un email real)
- [x] 2.3 Prueba en producción (solo los rechazos)

## QA (2026-12-01, vista previa #121)
- Coordinación, asesor y abogado: 403 "No tenés permiso para enviar el reporte.".
- Admin: 2026-02-31, solo dateTo, diez años y tipo "anual" → 400. El botón se ve en Detalle operativo (no se tocó: mandaría un email real).
- 0 filas nuevas en email_report_log: no salió ningún email. 0 errores de consola.
- Revisión de código: aviso de "no enviado" (iba por success:false), cuerpo ilegible y tipo vacío → 400, borde de 400 días. Fuera de alcance: "ayer" del botón se calcula en UTC (entre las 21 y las 24 de Argentina da hoy).
