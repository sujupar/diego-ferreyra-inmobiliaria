# Tareas — portales-ficha-manda

## 0. Sondas antes de codear (con avisos `[TEST`)
- [ ] 0.1 AP: PUT sobre un aviso reservado/suspendido → ¿cambia `EstadoPublicacion`?
- [ ] 0.2 ML: `UNIT_FLOOR` = 0 y = 4 en depto y PH (`POST /items/validate`)
- [ ] 0.3 ML: cambiar título y descripción de un aviso de inmuebles publicado

## 1. Base de datos (columnas, ANTES del deploy)
- [ ] 1.1 `20261210000001_aptos_en_ficha.sql` + `scripts/apply-aptos-en-ficha-pg.ts` (verifica con SELECT)
- [ ] 1.2 Tipos de la base con las dos columnas

## 2. Lógica pura (TDD)
- [ ] 2.1 `datos-de-ficha.ts`: características, UNIT_FLOOR, aptos, título (`tituloSugerido`), texto ML con recorrido
- [ ] 2.2 Alta ML/AP usa `datos-de-ficha.ts` (sin cambios de comportamiento salvo piso y aptos; tests existentes verdes)
- [ ] 2.3 `cambios-ficha.ts`: campos nuevos, descripción ML aparte
- [ ] 2.4 Atributos ocultos admitidos en `fetchCategoryAttributes`/`allowedAttributeIds`/`validarIds`
- [ ] 2.5 Precedencia ficha > overrides del asistente
- [ ] 2.6 `estado-portal.ts`: tabla, pausas manuales, not_yet_active, cambios seguidos, idempotencia, `ap_estado`
- [ ] 2.7 `editable-fields.ts`: title y aptos

## 3. Worker y rutas
- [ ] 3.1 Presupuesto de tiempo (18 s) y lotes de 5
- [ ] 3.2 `processUpdates` con `reclamar_sync_listing`, sin `update_in_progress`, incluye `paused`, reaplica `ap_estado` si 0.1 lo pide
- [ ] 3.3 Escrituras de metadata con relectura y fusión (worker, `ml-publish`, `portal-actualizacion`)
- [ ] 3.4 `processEstados` con `estado_fallido`
- [ ] 3.5 `processPublishes`: relee estado comercial, código AP guardado, `needs_picture_check`, `ids_anteriores`, mapa
- [ ] 3.6 `syncPortalPropertyMap` en modo agregar (sin borrar)
- [ ] 3.7 `ml-publish`/`ap-publish` 409 si la propiedad no está disponible
- [ ] 3.8 `ml-aviso`/`ap-aviso`: campos de la ficha de solo lectura (400), con reserva
- [ ] 3.9 `portal-actualizacion` con `tipo: ficha | estado`
- [ ] 3.10 Ruta de edición de ficha con title/aptos (abogado 403)

## 4. Interfaz
- [ ] 4.1 "Modificar ficha": Título con contador y aptos (390 y 1280 px)
- [ ] 4.2 "Editar datos del aviso": campos de ficha de solo lectura con enlace
- [ ] 4.3 Visita Sección 08 → columnas al captar
- [ ] 4.4 Franja "Revisar" con `apto_en_conflicto`; tarjetas "Actualizando el estado…" y fallo de estado con Reintentar
- [ ] 4.5 Reactivar manual con propiedad no disponible pide confirmación

## 5. QA fase 1 — vista previa
- [ ] 5.1 `[TEST FICHA MANDA]` publicada en ML y AP; marcas a mano + llamada al cron de la vista previa; cada escenario
- [ ] 5.2 Abogado 403; consola y red limpias; 390 y 1280 px

## 6. Despliegue
- [ ] 6.1 Merge (rebase) y deploy verificado
- [ ] 6.2 `20261210000002_ficha_manda_trigger.sql` + script con pruebas en SAVEPOINT
- [ ] 6.3 QA fase 2 en producción con la `[TEST`; cerrar todo lo `[TEST` al terminar
- [ ] 6.4 `scripts/cargar-aptos-desde-portales.ts` (simulación → `--commit`)
- [ ] 6.5 `scripts/estados-a-portales.ts` (simulación → OK del dueño → `--commit`), incluye UNIT_FLOOR de los publicados

## 7. Auditoría doble
- [ ] 7.1 Auditor 1 contra los escenarios; auditor 2 sobre el change y la auditoría del 1; hasta cero hallazgos de peso; `auditoria.md`
