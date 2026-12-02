# Tasks

- [x] 1.1 `getUser`, `/api/auth/me` (usa getUser), `POST /api/admin/impersonate` y la franja del layout: "ver como" exige quien mira admin/dueño activo; pruebas
- [x] 1.2 Diagnósticos: `settings.manage`, 401/403 JSON antes del try; pruebas
- [x] 1.3 `rangoDelBoton` en hora de Argentina y el botón lo usa; pruebas
- [x] 2.1 vitest + tsc
- [x] 2.2 QA en la vista previa: coordinación y asesor → 403 en los dos diagnósticos; admin → 200 (sin `login=1`); "ver como" sigue andando para el admin; el botón no se toca (mandaría un email)
- [x] 2.3 Prueba en producción

## QA (2026-12-01, vista previa #122)
- Coordinación y asesor: diag-gemini 403, diag-argenprop 403, empezar "ver como" 403.
- Admin: los dos diagnósticos 200; "ver como" al asesor de prueba → /api/auth/me devuelve el asesor y la franja se ve.
- Admin dado de baja (cuenta de QA desactivada un momento) con "ver como" puesto: /api/auth/me 401 y la página va a /login. Reactivado: 200. Al salir de "ver como" la franja desaparece. Cuenta de QA activa al final.
- Fechas del botón: cubiertas por pruebas (no se toca el botón: mandaría un email).
- 0 errores de consola. Revisión de código: sin errores; se hizo estricta la prueba de diagnósticos (exige 200). Aceptados: /api/auth/me da 401 (antes 404) a una sesión sin perfil; una cookie que apunta a un perfil borrado ya no muestra franja (expira sola en 4 h).
