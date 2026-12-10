# Diseño — portales-republicacion-mensual (v4, tras las auditorías 1, 2 y 3)

Depende de `portales-ficha-manda` (reserva `reclamar_sync_listing` en todo el worker, presupuesto de tiempo,
`processEstados`, mapa en modo agregar, `ids_anteriores`, metadata con relectura y fusión).

## 1. Base de datos — `20261210000003_republicacion_config.sql` (antes del deploy)
- Tabla `portal_republicacion_config`, fila única (`id boolean PRIMARY KEY DEFAULT true CHECK (id)`):
  `activa boolean NOT NULL DEFAULT false`, `dias integer NOT NULL DEFAULT 30 CHECK (dias BETWEEN 7 AND 90)`,
  `hora_desde smallint NOT NULL DEFAULT 3`, `hora_hasta smallint NOT NULL DEFAULT 6` (CHECK 0–23 y desde < hasta),
  `max_por_noche smallint NOT NULL DEFAULT 5 CHECK (max_por_noche BETWEEN 1 AND 20)`,
  **`solo_propiedades uuid[] NULL`** (si no es NULL, SOLO esas son elegibles: QA y encendido gradual sin tocar
  avisos reales), `updated_at`. Se inserta la fila con `activa=false`.
- RLS habilitada; SELECT para `is_operations_user()`; escritura solo service_role. Sin índices.
- Verificación con script `pg`: fila presente, `activa=false`, RLS activa, un INSERT de `authenticated` rechazado.

## 2. Estado de una renovación (en `property_listings.metadata`)
- `republicacion = { paso, token, desde, viejo: {id, url, id_aviso?, codigo?}, copia, nuevo?, intentos }`.
  `paso ∈ copiar | cerrar_viejo | publicar_nuevo | guardar`. Mientras exista, el listing está "renovándose".
- **Es una reserva larga que todos respetan:** `processEstados`, `processUpdates`, `processPublishes`,
  `/portales/sincronizar`, `ml-aviso`/`ap-aviso`, `ml-publish`/`ap-publish` (PATCH de pausa) no tocan un listing con
  `republicacion`: los procesos dejan sus marcas para después y las rutas responden 409 "Se está renovando el aviso,
  probá en unos minutos". El listing sigue `published` durante la renovación.
- Tras 3 fallos: `status='failed'`, `republicacion_fallida = {motivo, viejo, paso}`, y se borra `republicacion`.
  La tarjeta dice "No se pudo volver a publicar: <motivo>" con "Reintentar" (`portal-actualizacion` con
  `tipo:'republicacion'` → vuelve a poner `republicacion` en el paso guardado con `intentos=0`).
- `ids_anteriores = [{id, url, desde, hasta, id_aviso?}]` (desde = `last_published_at` del viejo).

## 3. Módulo puro `lib/portals/republicacion.ts` (tests)
- `estaEnVentana(ahora, cfg)` en America/Argentina/Buenos_Aires.
- `elegible(listing, propiedad, cfg, ahora)`: portal ML/AP, `status='published'`, `commercial_status='disponible'`,
  `status` de la propiedad ≠ `descartada`, `last_published_at <= ahora - dias`, `solo_propiedades` (si hay), y SIN
  ninguna de: `needs_update`, `estado_objetivo`, `estado_fallido`, `actualizacion_fallida`, `sync_en_curso` vigente,
  `reemplazo_pendiente`, `republicacion`, `republicacion_fallida`, `needs_pause_after_active`,
  `needs_close_after_active`, `needs_picture_check`, `pausado_por_estado`, `cerrado_por_estado`.
- `elegirSiguiente(candidatos, hechasEstaNoche, cfg)`: cada aviso por SU fecha; como mucho UNA propiedad por tick
  (todos sus avisos vencidos juntos); el tope cuenta **propiedades distintas** con evento `published`
  `origen='republicacion'` desde el inicio de la ventana de hoy. Primero la publicación más vieja.
- `siguientePaso`, reintentos, retomar.
- `copiaDeAvisoMl(item, descripcion, marca)` → body de `POST /items` (o relist, ver §5) con
  `seller_custom_field = marca` (`rep:<listingId>:<token>`), fotos por `{id}` en el mismo orden, atributos
  escribibles + ocultos admitidos, video, ubicación, tipo de publicación. `copiaDeAvisoAp(aviso, …)` →
  `armarAvisoRepublicado` del mismo tipo con fotos según la sonda 1.2.
- `idsDeMercadoLibreEnPeriodo(listing, desde, hasta)`: actual + `ids_anteriores` cuyo intervalo se superpone.

## 4. Worker — `processRepublicaciones`
Sigue el orden único del tick definido en `portales-ficha-manda` §3 (retomar renovaciones a medias primero; empezar
una nueva después de las publicaciones) y su `TECHO_TICK_MS`.
1. **Retomar** (a cualquier hora, aunque `activa=false`: una renovación empezada se termina): listings con
   `republicacion`, con `reclamar_sync_listing`.
2. **Empezar** solo si `activa`, en ventana y lo que queda del tick alcanza para el peor caso medido de
   `cerrar_viejo` + `publicar_nuevo`.
3. Pasos:
   - `copiar`: leer el vivo; exige ML `active` / AP vigente (si ML lo cerró, pausó o está en revisión por fuera, se
     aborta sin tocar nada y se anota). Guarda la copia armada (así un corte no depende de un aviso ya cerrado).
   - `cerrar_viejo`: ML `cerrar` (si ya está cerrado, seguir); AP `setEstado(eliminado)` (404/eliminado, seguir).
   - `publicar_nuevo`: antes, releer `commercial_status`/`estado_objetivo` → si ya no es disponible, se guarda el
     listing `closed`+`cerrado_por_estado` y termina (sin publicar). Antes de crear, **buscar si ya existe**:
     ML por `seller_custom_field` (`/users/{id}/items/search` con el filtro que confirme la sonda 1.1); AP leyendo
     el código siguiente (`partirCodigo`/`codigoNumero`) y aceptando solo un aviso vivo con **`IdAviso` distinto del
     viejo** (si aparece el viejo vivo, volver a `cerrar_viejo`). Recién ahí publicar.
   - `guardar`: `external_id`, `external_url`, `last_published_at=now()`, AP `codigo`/`aviso_id`,
     `ids_anteriores += viejo`, ML `needs_picture_check` con `fotos_esperadas` = cantidad de la copia (no la ficha),
     `syncPortalPropertyMap` en modo agregar (AP con IdAviso), evento `published` `origen='republicacion'` con el id
     viejo, borrar `republicacion`. Si quedó `needs_update`/`estado_objetivo` pendiente, se procesa sobre el aviso
     nuevo en los ticks siguientes (ya no está bloqueado).

## 5. Sondas antes de codear (con avisos `[TEST`)
- 1.1 ML: cerrar + `POST /items/{id}/relist` en inmuebles: ¿copia descripción, fotos, atributos, video, ubicación?
  ¿acepta `seller_custom_field`? ¿se puede buscar por él? Decide relist vs copia; evidencia en `auditoria.md`.
- 1.2 AP: eliminar + POST: ¿el código queda libre o salta a `…r2`?, ¿acepta las URLs de fotos de Argenprop en un
  aviso nuevo (si no, se usan las de la ficha)?, ¿conserva características, AptoCredito y video?

## 6. Consumidores
- `lib/informes/fuentes/index.ts`: ids de ML = `idsDeMercadoLibreEnPeriodo` del listing MÁS las filas del mapa de la
  propiedad que no son de la plataforma (avisos subidos a mano y conectados: `notes IS NULL OR notes <> 'property:<id>'`),
  ordenadas por `updated_at desc` (hoy `limit(5)` sin orden).
- `processPictureChecks`: compara con `metadata.fotos_esperadas` si existe.
- UI de Difusión: "Publicado el dd/mm · se renueva el dd/mm" (`last_published_at + dias`; si la config está
  apagada, sin "se renueva") y el fallo de republicación.
- `portal-health`, `descripcion/servicio`, `portal-description-bridge`: leen el `external_id` actual (siguen igual).

## 7. QA
- Vista previa: `solo_propiedades = {[TEST REPUBLICAR]}`, `activa=true` y `last_published_at` de la `[TEST`
  retrocedido 31 días; ventana de prueba = hora actual por SQL; llamar al cron de la VISTA PREVIA. El worker viejo
  de producción no conoce la tabla ni `republicacion`: no interfiere. Casos: renovación completa en los dos
  portales; corte forzado DESPUÉS del POST (variable de entorno de prueba que corta tras `publicar_nuevo`) y retomar
  sin duplicar; reservar a mitad; consulta de prueba con el id viejo; informe con un período que cruza la renovación.
- Al terminar: config `activa=false`, `solo_propiedades=NULL`, ventana 3–6.
- Encendido: `solo_propiedades = {una propiedad que elija el dueño}` una noche → revisión a la mañana → `NULL`.

## 8. Correcciones de la auditoría 2
- **Reserva larga (N20):** también responden 409 "Se está renovando el aviso" `DELETE /ml-publish`, `POST
  /ml-publish`, `POST /ap-publish` y `POST /portal-actualizacion` (cualquier tipo).
- **Reintentar una renovación fallida (N16):** la ruta verifica que el listing siga `failed` con el mismo
  `external_id` viejo antes de reencolar; si algo ya lo publicó, responde 409.
- **Cerrado por estado a mitad (N13):** si se reserva después de `cerrar_viejo`, el listing queda
  `closed`+`cerrado_por_estado`; al volver a Disponible, ML y AP se REPUBLICAN por `processPublishes` (en AP
  `setEstado(publicado)` no sirve sobre un aviso eliminado). Ver tabla de estados en `portales-ficha-manda`.
- **Sin marca buscable (B2 a medias):** si la sonda 1.1 muestra que ML no permite buscar por `seller_custom_field`,
  se busca entre los ítems de la cuenta en TODOS los estados (no solo activos) con el mismo título creados después
  de `republicacion.desde`, y no se reintenta `publicar_nuevo` antes de 5 minutos desde el intento anterior; si aparece
  más de uno, se frena y se marca fallido para revisión (nunca se publica un tercero).
- **QA aislada (N14):** `WORKER_SOLO_PROPIEDADES` en la vista previa, igual que en ficha-manda.
