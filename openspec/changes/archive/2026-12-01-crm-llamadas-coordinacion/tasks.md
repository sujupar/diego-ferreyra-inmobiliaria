# Tasks

## 1. Servidor
- [x] 1.1 Exportar `cargarPersonas`; `seccionLlamadasDelPeriodo(rango)` que devuelve SOLO `SeccionLlamadas`
- [x] 1.2 `GET /api/metrics/llamadas`: 401/403/400; `metrics.view` o coordinador
- [x] 1.3 Pruebas de la ruta (401, 403 asesor, coordinación y dueño 200, 400 fechas, claves exactas del JSON)

## 2. Pantalla
- [x] 2.1 `metrics/page.tsx` de servidor que elige por rol (otros roles → Inicio); `MetricasCompletas` con lo de hoy
- [x] 2.2 `LlamadasCoordinacion` (período + `SeccionLlamadas` sin número)
- [x] 2.3 Menú: "Métricas" para la coordinación
- [x] 2.4 Pruebas (menú: coordinación con /metrics y sin /embudos; pantalla)

## 3. Verificación
- [x] 3.1 vitest acotado + tsc
- [x] 3.2 QA en la vista previa como coordinación (solo la sección; tablero 403) y como admin (sin cambios), 390 y 1280 px
- [x] 3.3 Prueba en producción

## QA (2026-12-01, vista previa #119; solo lectura, sin datos de prueba)
- Admin: Tablero y sección sola 200, misma sección (JSON idéntico); pestañas de siempre.
- Coordinación: /metrics muestra solo "Llamadas a las solicitudes" (sin USD, inversión ni facturación, sin pestañas); menú con Métricas y sin Embudos; la sección sola es igual a la del admin y trae solo `llamadas`; tablero y panel 403, funnel redirige sin datos. 1280 y 390 px.
- Asesor: /metrics vuelve a /inicio; la sección 403.
- Revisión de código: sin errores bloqueantes; se sumó la prueba del "5" del Tablero. Las fechas imposibles (2026-02-31) pasan la validación igual que en la ruta del Tablero: queda así.
