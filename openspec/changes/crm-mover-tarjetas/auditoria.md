# Auditoría

## Artefactos (1.3)

| # | Sev. | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Crítico | `advance` con `notes` pisa todas las notas | La ventana no manda `notes`; campo nuevo `nota` que se agrega debajo; escenario "Las notas no se pierden" |
| 2 | Alto | Una tarjeta vieja puede mover para atrás | `desde` en `advance` → 409 "El proceso cambió" |
| 3 | Alto | Seguimiento desde la ventana no creaba la tarea | Seguimiento lleva al proceso (su formulario crea la tarea) |
| 4 | Alto | Reagendar: PUT + advance no atómico y distinto de hoy | Reagendar lleva al proceso |
| 5 | Alto | "Qué falta" para coordinar incompleto; clase gratuita/sin persona dan 409 | `faltaParaCoordinar` con `validarDatosCliente` y las reglas de la ruta; clase/sin persona → formulario |
| 6 | Medio | Un asesor no puede elegir asesor | Selector solo con `puedeReasignarAsesor` |
| 7 | Medio | `canAccessDeal` deja pasar al rol `agent` | `puedeCerrarProceso` (regla de la ficha) |
| 8 | Medio | 422 por datos del cliente | Texto + "Completar datos" |
| 9 | Medio | Asa/"Mover" dentro del `<Link>` | Tarjeta `<div>`, link en el nombre que cubre la tarjeta, botones hermanos |
| 10 | Medio | `KeyboardSensor` y anuncios en inglés | Sin `KeyboardSensor` (teclado = "Mover"); anuncios en español |
| 11 | Bajo | Tras la visita sigue a crear la tasación | Aceptado y documentado (D6) |
| 12 | Bajo | Destinos sin columna; Deshacer; Descartar fuera de pantalla | `destinos` filtra; "Deshacer" con `undo-lost`; zona fija abajo |
