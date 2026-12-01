# Tasks

## 1. Código
- [x] 1.1 `HORA_AVISO_TODO_EL_DIA = '10:00'` y `mananaALas10` en `lib/tareas/agenda.ts`
- [x] 1.2 `vencimientoEnHistorial` y los textos de `NuevaTarea` leen la constante
- [x] 1.3 `HojaPosponer`: opción "Mañana a las 10:00" y hora inicial 10:00
- [x] 1.4 Pruebas actualizadas (agenda, NuevaTarea, HojaPosponer, aviso-guardado: la línea de tiempo dice "todo el día")

## 2. Verificación
- [x] 2.1 vitest acotado + tsc
- [x] 2.2 QA en la vista previa: tarea [TEST] de hoy todo el día; campanita antes/después de las 10 (por reglas puras) y Posponer → "Mañana a las 10:00" guarda 10:00
- [x] 2.3 Prueba en producción después del merge

## QA (2026-12-01, vista previa #118)
- Tarea [TEST] de hoy todo el día: en "Ahora" de la campanita (19:55).
- Posponer ofrece "Mañana a las 10:00 · mié 2 dic"; guardó 2026-12-02 10:00; aviso "Pospuesta para mañana 10:00".
- Nueva tarea: "Sin hora. Avisa desde las 10:00."; ninguna 9:00 en el formulario.
- 0 errores de consola; datos de prueba borrados (0).
