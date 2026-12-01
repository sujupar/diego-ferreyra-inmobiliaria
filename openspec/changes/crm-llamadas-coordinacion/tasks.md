# Tasks

## 1. Servidor
- [ ] 1.1 Exportar `cargarPersonas`; `seccionLlamadasDelPeriodo(rango)` que devuelve SOLO `SeccionLlamadas`
- [ ] 1.2 `GET /api/metrics/llamadas`: 401/403/400; `metrics.view` o coordinador
- [ ] 1.3 Pruebas de la ruta (401, 403 asesor, coordinación y dueño 200, 400 fechas, claves exactas del JSON)

## 2. Pantalla
- [ ] 2.1 `metrics/page.tsx` de servidor que elige por rol (otros roles → Inicio); `MetricasCompletas` con lo de hoy
- [ ] 2.2 `LlamadasCoordinacion` (período + `SeccionLlamadas` sin número)
- [ ] 2.3 Menú: "Métricas" para la coordinación
- [ ] 2.4 Pruebas (menú: coordinación con /metrics y sin /embudos; pantalla)

## 3. Verificación
- [ ] 3.1 vitest acotado + tsc
- [ ] 3.2 QA en la vista previa como coordinación (solo la sección; tablero 403) y como admin (sin cambios), 390 y 1280 px
- [ ] 3.3 Prueba en producción
