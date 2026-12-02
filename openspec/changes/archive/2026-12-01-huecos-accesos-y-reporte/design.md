# Design

## D1. "Ver como": activo además de rol

La lectura del perfil real pasa a traer `role, is_active`, y la rama de "ver como" exige
`is_active !== false`. Si falla, NO se devuelve null en la rama: se cae al camino normal, que
ya devuelve null a un perfil inactivo (`leerUsuario`). Resultado: un admin dado de baja queda
afuera con o sin cookie.

`GET /api/auth/me` (lo leen ~15 pantallas para saber el rol) repetía esta lógica a mano, sin
`is_active` en ninguna rama: un usuario dado de baja con el token vivo seguía recibiendo su
rol. Pasa a ser `getUser()` y devuelve `{ id, role, full_name }` del perfil resuelto (el
mirado, si hay "ver como"); sin usuario, 401 (antes 404 si faltaba el perfil). El inicio de
"ver como" exige también `is_active` (auditoría 2). La franja del layout pasa de
`isImpersonating()` (¿existe la cookie?) a `user._impersonatedBy` (auditoría 3).

Se mantiene que el perfil MIRADO pueda estar inactivo (diagnosticar una cuenta dada de baja es
uso legítimo, comentario existente); las rutas que miran `is_active` del perfil devuelto (como
`accesoMetricas`) siguen rechazándolo, igual que hoy.

`getUser` lee cookies y Supabase: la prueba mockea `next/headers`, `./sesion`,
`@/lib/supabase/server` y el cliente de service role.

## D2. Diagnósticos: solo admin, JSON

Hoy usan `requireAuth()` dentro de un `try`: la redirección de Next se tragaría en el catch.
Se reemplaza por `getUser()` antes del `try`: sin usuario 401, sin `settings.manage` 403
(`{ error }`). Pasa quien tiene `settings.manage` (admin y dueño): el mismo permiso que
muestra "Herramientas" en el menú (`lib/nav/sections.ts`) y las páginas `/admin/*`, que el
dueño sí ve. No se le quita nada al dueño; salen asesores y coordinación.

## D3. Fechas del botón

`rangoDelBoton(variante, ahora)` en `lib/marketing/fechas-reporte.ts`, puro: parte de
`hoyArgentina(ahora)` y resta días con `sumarDias` (las dos de `lib/metrics/panel/rango.ts`,
que no tienen dependencias de servidor). Diario: ayer. Semanal: los 7 días que terminan ayer.
Mensual: los 30 días que terminan ayer (como hoy: de hoy−30 a hoy−1). Las mismas longitudes
que hoy; solo cambia el día de referencia.
