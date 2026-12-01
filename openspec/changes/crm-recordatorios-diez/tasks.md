# Tasks

## 1. Código
- [ ] 1.1 `HORA_AVISO_TODO_EL_DIA = '10:00'` y `mananaALas10` en `lib/tareas/agenda.ts`
- [ ] 1.2 `vencimientoEnHistorial` y los textos de `NuevaTarea` leen la constante
- [ ] 1.3 `HojaPosponer`: opción "Mañana a las 10:00" y hora inicial 10:00
- [ ] 1.4 Pruebas actualizadas (agenda, NuevaTarea, HojaPosponer, aviso-guardado: la línea de tiempo dice "todo el día")

## 2. Verificación
- [ ] 2.1 vitest acotado + tsc
- [ ] 2.2 QA en la vista previa: tarea [TEST] de hoy todo el día; campanita antes/después de las 10 (por reglas puras) y Posponer → "Mañana a las 10:00" guarda 10:00
- [ ] 2.3 Prueba en producción después del merge
