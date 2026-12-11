# Tareas — portales-ficha-manda

## 0. Sondas antes de codear (con avisos `[TEST`)
- [x] 0.1 AP: PUT sobre un aviso reservado/suspendido → ¿cambia `EstadoPublicacion`?
- [x] 0.2 ML: `UNIT_FLOOR` = 0 y = 4 en depto y PH (`POST /items/validate`)
- [x] 0.3 ML: cambiar título y descripción de un aviso de inmuebles publicado
- [ ] 0.4 Medir el techo real de una función en Netlify (duración de ticks en la vista previa) → `TECHO_TICK_MS`
- [x] 0.5 ML: `seller_custom_field` aceptado en inmuebles y búsqueda de ítems por esa marca

## 1. Base de datos (columnas, ANTES del deploy)
- [x] 1.1 `20261210000001_aptos_en_ficha.sql` (aptos + `status_antes_de_descartar`) + `scripts/apply-aptos-en-ficha-pg.ts` (verifica con SELECT)
- [x] 1.2 Tipos de la base con las dos columnas

## 2. Lógica pura (TDD)
- [x] 2.1 `datos-de-ficha.ts`: características, UNIT_FLOOR, aptos, título (`tituloSugerido`), texto ML con recorrido
- [x] 2.2 Alta ML/AP usa `datos-de-ficha.ts` (sin cambios de comportamiento salvo piso y aptos; tests existentes verdes)
- [x] 2.3 `cambios-ficha.ts`: campos nuevos, descripción ML aparte
- [x] 2.4 Atributos ocultos admitidos en `fetchCategoryAttributes`/`allowedAttributeIds`/`validarIds`
- [x] 2.5 Precedencia ficha > overrides del asistente
- [x] 2.6 `estado-portal.ts`: tabla, pausas manuales, not_yet_active, cambios seguidos, idempotencia, `ap_estado`
- [x] 2.7 `editable-fields.ts`: title y aptos
- [x] 2.8 `metadataFinalTrasEnvio` por `ficha_version` (sin cambio / cambio durante el envío / fallo)
- [x] 2.9 Tabla de estados completa (alquiler→alquilado, failed/draft→nada, pausa manual no se marca)
- [x] 2.10 `buildStatusPatch`: guarda `status_antes_de_descartar` al descartar y lo restaura al salir
- [x] 2.11 0 se manda; vacío no borra; FLOORS escrito por la plataforma se vacía

## 3. Worker y rutas
- [ ] 3.1 Presupuesto de tiempo `TECHO_TICK_MS` (medido en 0.4) y lotes de 5 — código listo con 20 s provisorio; falta el valor medido
- [x] 3.2 `processUpdates` con `reclamar_sync_listing`, sin `update_in_progress`, incluye `paused`, reaplica `ap_estado` si 0.1 lo pide
- [x] 3.3 Escrituras de metadata con relectura y fusión (worker, `ml-publish`, `portal-actualizacion`)
- [x] 3.4 `processEstados` con `estado_fallido`
- [x] 3.5 `processPublishes`: relee estado comercial, código AP guardado, `needs_picture_check`, `ids_anteriores`, mapa
- [x] 3.6 `syncPortalPropertyMap` en modo agregar (sin borrar)
- [x] 3.7 `ml-publish`/`ap-publish` 409 si la propiedad no está disponible
- [x] 3.8 `ml-aviso`/`ap-aviso`: campos de la ficha de solo lectura (400), con reserva
- [x] 3.9 `portal-actualizacion` con `tipo: ficha | estado`
- [x] 3.10 Ruta de edición de ficha con title/aptos (abogado 403)
- [x] 3.11 `processPublishes` con reserva con vencimiento, marca buscable y adopción; `publishing` viejos → `pending`
- [x] 3.12 Rutas manuales de estado y `republicarAp` actualizan `ap_estado` y borran marcas `*_por_estado`
- [x] 3.13 Mapa en modo agregar hereda quién muestra; `ids_anteriores` en todo camino que cambia `external_id`
- [x] 3.14 `ml-preview`/`ap-preview`: título y descripción a la ficha solo al publicar
- [x] 3.15 Filtro `solo` del worker según el host (fuera de inmodf.com.ar sin `solo` no procesa nada)

## 4. Interfaz
- [x] 4.1 "Modificar ficha": Título con contador y aptos (390 y 1280 px)
- [x] 4.2 "Editar datos del aviso": campos de ficha de solo lectura con enlace
- [x] 4.3 Visita Sección 08 → columnas al captar
- [x] 4.4 Franja "Revisar" con `apto_en_conflicto`; tarjetas "Actualizando el estado…" y fallo de estado con Reintentar
- [x] 4.5 Reactivar manual con propiedad no disponible pide confirmación
- [x] 4.6 Asistentes: aviso "cambia los dos portales" al publicar; paso Campos de solo lectura para datos de la ficha

## 5. QA fase 1 — vista previa
> **Regla del dueño (2026-12-10):** las pruebas son publicaciones REALES en MercadoLibre y Argenprop, hechas desde la interfaz de la plataforma en el navegador (como lo haría un asesor: crear la propiedad, pasar por los asistentes de publicación, editar la ficha, cambiar el estado), nunca solo por scripts internos. Propiedad con título `[TEST`, sin dirección ni datos de clientes reales. Cada aviso de prueba se cierra/elimina en ambos portales INMEDIATAMENTE al terminar el escenario, y se verifica en el portal que quedó cerrado.

- [x] 5.0 Por la interfaz: crear `[TEST FICHA MANDA]`, publicarla con el asistente de ML y el de AP; comprobar en el portal (ML `GET /items`, AP aviso) que salió con título, texto, fotos, características y aptos de la ficha
- [x] 5.1 `[TEST FICHA MANDA]` publicada en ML y AP; llamada al cron de la vista previa con `solo=<id de la [TEST]>`; marcas a mano + llamada al cron de la vista previa; cada escenario
- [x] 5.2 Abogado 403; consola y red limpias; 390 y 1280 px

## 6. Despliegue
- [ ] 6.1 Merge (rebase) y deploy verificado
- [ ] 6.2 `20261210000002_ficha_manda_trigger.sql` + script con pruebas en SAVEPOINT
- [ ] 6.3 QA fase 2 en producción, por la interfaz en el navegador: editar título, texto, fotos, características y aptos de la `[TEST`; reservar → disponible → vendida; ver en cada portal que el aviso cambió. Cerrar/eliminar los avisos `[TEST` en ML y AP al terminar y verificarlo en el portal
- [ ] 6.4 `scripts/cargar-aptos-desde-portales.ts` (simulación → `--commit`)
- [ ] 6.5 `scripts/estados-a-portales.ts`: simulación con acciones de estado y diferencias campo por campo → OK del dueño → `--commit` (incluye UNIT_FLOOR y FLOORS)

## 7. Auditoría doble
- [ ] 7.1 Auditor 1 contra los escenarios; auditor 2 sobre el change y la auditoría del 1; hasta cero hallazgos de peso; `auditoria.md`

> QA 2026-12-11 (vista previa, `[TEST FICHA MANDA]`, fotos neutras): título + ambientes + fotos → `actualizaciones:2`, los dos portales al día (AP pasó a las fotos nuevas); aptos → AP `APTO_PROFESIONAL:true` (AP no devuelve los "No"); reservada → ML `paused` + AP `RESERVADO`; disponible → ML `active` + AP `VIGENTE`; dada de baja → ML `closed` + AP `SUSPENDIDO`; sin `solo` → `alcance:"nada"`. Tick de 2 avisos: 3,6–5,7 s (sonda 0.4). Abogado: 403 por `puedeDifundir`/`contexto.ts` (revisado en código, sin cuenta de abogado para probar en vivo). Hallazgo aparte: un aviso ML **cerrado** no se puede volver a publicar desde la pantalla (lo cubre el cambio 2).
