# Proposal

## Why

Tres huecos que encontraron las auditorías de `crm-llamadas-coordinacion` y
`reportes-envio-permiso`; el dueño pidió cerrarlos juntos (2026-12-01):

1. **"Ver como" de un admin dado de baja.** `getUser` deja que un admin o dueño mire la
   plataforma como otra persona (cookie `impersonate_user_id`). Verifica el ROL de quien mira,
   pero no si sigue ACTIVO: un admin dado de baja con esa cookie seguiría entrando como otra
   persona, aunque sin ella ya no entra.
2. **Diagnósticos abiertos.** `GET /api/marketing/diag-gemini` y `diag-argenprop` (estado de la
   conexión con Gemini y con Argenprop; `?login=1` hace un login real a Argenprop) los puede
   pedir cualquier rol salvo el abogado: asesores y coordinación incluidos. Son herramientas
   de administración.
3. **"Último día" del botón de reportes.** `SendTestReport` calcula "ayer" con la hora UTC:
   entre las 21 y las 24 de Argentina ya es el día siguiente en UTC, y manda el reporte de hoy
   (incompleto) en vez del de ayer. Lo mismo corre una fecha la semana y el mes.

## What Changes

1. "Ver como" exige que quien mira sea admin o dueño Y esté activo. Si no, la cookie se ignora
   y sigue el camino normal (que a un usuario inactivo lo trata como sin sesión). Vale en los
   tres lugares que lo deciden: `getUser`, `GET /api/auth/me` (repetía la lógica sin mirar
   `is_active`, ni siquiera sin "ver como": ahora usa `getUser`) y el inicio de "ver como"
   (`POST /api/admin/impersonate`). La franja "viendo como" sale de lo que resolvió `getUser`,
   no de que exista la cookie.
2. Los dos diagnósticos responden solo a admin y dueño (los que ven "Herramientas"): 401 sin
   sesión, 403 a los demás, en JSON.
3. El botón calcula "ayer", "últimos 7 días" y "últimos 30 días" en hora de Argentina.

## Impact

`lib/auth/get-user.ts`, `app/api/auth/me/route.ts`, `app/api/admin/impersonate/route.ts`,
`app/(dashboard)/layout.tsx`, `app/api/marketing/diag-gemini/route.ts`,
`app/api/marketing/diag-argenprop/route.ts`, `components/metrics/SendTestReport.tsx`,
`lib/marketing/fechas-reporte.ts` (`rangoDelBoton`, puro), pruebas. Sin migraciones.
