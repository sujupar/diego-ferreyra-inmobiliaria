# Tasks

- [ ] 1.1 La ruta usa `accesoMetricas` antes de leer el cuerpo
- [ ] 1.2 Validar `dateFrom`/`dateTo` (`lib/marketing/fechas-reporte.ts`) y que el cuerpo sea un objeto
- [ ] 1.4 El botón dice a cuántos destinatarios salió; el middleware prueba el 401 de la ruta
- [ ] 1.3 Pruebas: 401, 403 por rol (coordinador, asesor, abogado), 400 tipo/fechas, admin/dueño envían; nunca se llama a `sendFunnelReport` sin permiso
- [ ] 2.1 vitest + tsc
- [ ] 2.2 QA en la vista previa: coordinación y asesor reciben 403 sin envío (registro de reportes sin filas nuevas); admin ve el botón (sin tocarlo: mandaría un email real)
- [ ] 2.3 Prueba en producción (solo los rechazos)
