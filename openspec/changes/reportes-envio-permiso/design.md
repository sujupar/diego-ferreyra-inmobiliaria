# Design

## D1. Quién: `metrics.view`, con `accesoMetricas`

El único llamador es `SendTestReport` en Métricas → Detalle operativo, que ven admin y dueño
(`metrics.view`; desde `crm-llamadas-coordinacion` la coordinación ve en /metrics solo su
sección de llamadas, sin ese botón). Se usa `accesoMetricas` (`lib/metrics/panel/permiso.ts`),
que contesta JSON 401/403 en vez de redirigir como `requireAuth`/`requirePermission`: el botón
hace `fetch` y muestra `data.error`.

`settings.manage` (el del historial de reportes) es hoy el mismo conjunto de roles, pero el
botón vive en Métricas: se ata al permiso de la pantalla donde está.

## D2. Fechas

`dateFrom`/`dateTo` llegaban sin validar a `sendFunnelReport` (y de ahí a la consulta a Meta y
al asunto del email). Se exige `YYYY-MM-DD` y `desde <= hasta`; con solo `dateFrom` sigue
siendo un día único. Un tipo inválido sigue dando 400.

## D3. Lo que no cambia

El cron (`/api/cron/send-report`, `x-cron-secret`) y `GET /api/marketing/reports/history`
(`settings.manage`) quedan igual.
