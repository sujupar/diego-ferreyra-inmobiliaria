# Design

## D1. Quién: `metrics.view`, con `accesoMetricas`

El único llamador es `SendTestReport` en Métricas → Detalle operativo, que ven admin y dueño
(`metrics.view`; desde `crm-llamadas-coordinacion` la coordinación ve en /metrics solo su
sección de llamadas, sin ese botón). Se usa `accesoMetricas` (`lib/metrics/panel/permiso.ts`),
que contesta JSON 401/403 en vez de redirigir como `requireAuth`/`requirePermission`: el botón
hace `fetch` y muestra `data.error`. El 403 se reescribe a "No tenés permiso para enviar el
reporte." (el de `accesoMetricas` habla de "ver las métricas"). Sin sesión, el 401 lo da antes
el middleware (la ruta no es pública); el de la ruta queda para un usuario inactivo.
"Ver como": `getUser` devuelve el perfil que se está viendo, así que un admin viendo como
asesor recibe 403, como en el resto de Métricas.

`settings.manage` (el del historial de reportes) es hoy el mismo conjunto de roles, pero el
botón vive en Métricas: se ata al permiso de la pantalla donde está.

## D2. Fechas

`dateFrom`/`dateTo` llegaban sin validar a `sendFunnelReport` (y de ahí a la consulta a Meta y
al asunto del email). `fechasDelPedido` (lib, pura: un `route.ts` de Next no puede exportar
otra cosa que los handlers) exige días reales (`2026-02-31` no pasa), `desde <= hasta` y a lo
sumo 400 días; con solo `dateFrom` sigue siendo un día único; `dateTo` solo, 400 (antes se
ignoraba en silencio). Un tipo inválido o un cuerpo que no es objeto, 400.

## D3. Lo que no cambia

El cron (`/api/cron/send-report`, `x-cron-secret`) y `GET /api/marketing/reports/history`
(`settings.manage`) quedan igual.

## D4. Visto en la auditoría, fuera de este cambio

- "Ver como" con un admin dado de baja: `getUser` mira el rol del admin real pero no si sigue
  activo (`lib/auth/get-user.ts`, rama de impersonación). Hueco anterior; otro cambio.
- `diag-gemini` y `diag-argenprop` (`app/api/marketing/`) dejan pasar a asesor y coordinación.
- El cron (`/api/cron/send-report`) tampoco valida `from`/`to`; está detrás de su secreto.
