# Proposal

## Why

`POST /api/marketing/reports` dispara el envío por email del reporte del embudo (Meta + CRM) a
los destinatarios configurados. Hoy solo pide tener sesión (`requireAuth`): un asesor, el
abogado o la coordinación pueden dispararlo, una y otra vez. No ven el contenido (el email va a
los destinatarios), pero cada disparo es un email real a la dirección del negocio, una lectura a
Meta y una fila en el registro de reportes. Lo encontró la auditoría de
`crm-llamadas-coordinacion` y el dueño pidió cerrarlo (2026-12-01).

## What Changes

- La ruta deja pasar solo a quien ve Métricas (`metrics.view`: admin y dueño), que son quienes
  tienen el botón "Enviar reporte por email" (Métricas → Detalle operativo).
- Responde JSON: 401 sin sesión, 403 sin permiso, con un mensaje que el botón ya muestra. Nunca
  redirige (un fetch seguiría la redirección y el botón leería HTML).
- Las fechas opcionales (`dateFrom`, `dateTo`) tienen que ser días que existen, en orden, de a
  lo sumo 400 días, y `dateTo` sin `dateFrom` no vale; si no, 400 sin enviar nada. Un cuerpo
  que no es un objeto también da 400 (antes, 500).
- De paso, el botón dice a cuántos destinatarios salió el reporte: hoy decía siempre "0
  campañas, 0 etapas" (leía campos que la ruta nunca devolvió).
- El envío automático (pg_cron → `/api/cron/send-report`, con su secreto) no cambia.

## Impact

`app/api/marketing/reports/route.ts` y su prueba nueva, `lib/marketing/fechas-reporte.ts`
(nuevo, puro), `components/metrics/SendTestReport.tsx`, `lib/supabase/middleware.test.ts`. Spec nueva `reportes-embudo`. Sin
migraciones.
