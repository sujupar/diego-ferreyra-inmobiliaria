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

## Revisión de código (4.2)

Sin bugs críticos; verificado: el cuerpo de coordinar coincide con el formulario, `desde` contra `etapaCRM`, el link no tapa los botones, soltar no abre la ficha, el menú y la zona no se recortan, sin doble envío.

| # | Sev. | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | Media | `handleLost` de la página traga el 403; "Mover" visible para el rol `agent` | `handleLost` muestra el error; "Mover" solo para admin, dueño, coordinador y asesor |
| 2 | Media-baja | Menú y ventana pelean por el foco | La ventana se abre después de cerrar el menú; el menú no devuelve el foco |
| 3 | Baja-media | Tras "Deshacer" queda la nota del descarte | Se saca si es lo último de las notas (si no, queda: no se toca lo ajeno) |
| 4 | Baja | Asesor dado de baja precargado en el selector | Se vacía si no está en la lista |
| 5 | Baja | `desde in NOMBRE_ETAPA` acepta `toString` | `Object.hasOwn` |
| 6 | Baja | Cualquier error de `getDeal` era 404 | Solo `PGRST116`; el resto, 500 |
| 7 | Baja | El `DragOverlay` duplicaba link y "Mover" | Sin controles, `aria-hidden` e `inert` |

## QA en la vista previa (4.3, deploy-preview-113)

Dos procesos `[TEST]` (sin email, origin vacío, con "Nota previa del proceso"), como coordinación a 1280 px:
1. Arrastrar con el mouse Solicitud → Coordinada: abre la ventana; sin email ni datos de la propiedad dice qué falta y "Completar y coordinar" lleva a `/pipeline/new?deal=…`; la etapa no cambia.
2. "Mover" Coordinada → No realizada: queda `not_visited`, notas intactas.
3. Descartar con motivo: `lost`, el motivo se agrega debajo; "Deshacer" lo vuelve a `not_visited` y saca la nota.
4. `desde` viejo → 409 `YA_CAMBIO_DE_ETAPA`, no se mueve. 5. Asesor sobre proceso ajeno → 403.
Advertencia de consola del asa (`aria-hidden` con foco) → corregida (asa `<span>` sin foco); repetido: 0 errores. Datos borrados: 0 filas.
Coordinar con todos los datos no se probó en la vista previa a propósito (manda el email de "Tasación agendada" a personas reales): lo cubren los tests, con el mismo cuerpo que el formulario de hoy.
