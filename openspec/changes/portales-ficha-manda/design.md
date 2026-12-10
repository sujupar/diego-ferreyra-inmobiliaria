# Diseño — portales-ficha-manda (v2, tras la auditoría 1)

## Lo que ya existe y se reusa (verificado en el código)
- Trigger `trg_requeue_listings_on_update` (AFTER UPDATE en `properties`, activo; función en
  `20261111000001_requeue_sin_precio.sql`): marca `needs_update` + `cambios_ficha` (fotos, expensas) en listings
  `published` de propiedades `status='approved'`.
- Worker `lib/portals/worker.ts` (pg_cron `publish-listings`, cada minuto): `processUnpublishes`, `processUpdates`,
  `processPausesAfterActive`, `processClosesAfterActive`, `processPictureChecks`, `processPublishes`.
- Edición sobre el aviso VIVO: `armarActualizacionMl` (ML; `CambiosMl` = título, valores, precio, fotos; la
  descripción va aparte como 3er argumento de `enviarEdicion`) y `armarAvisoActualizado` (AP; título, descripción,
  valores, precio, fotos; PUT reemplaza el aviso entero).
- Reserva con vencimiento `reclamar_sync_listing` / `liberar_sync_listing` (3 min).
- Adaptadores: ML `pause`, `cerrar`, reactivar (`PUT status:active`); AP `setEstado(codigo, …)`.
- Mapa de consultas `syncPortalPropertyMap` (`lib/portals/mapa-avisos.ts`) — HOY BORRA la fila anterior de la
  propiedad+portal antes de insertar (línea 37).

## 1. Base de datos
Dos migraciones, aditivas, aplicadas por script `pg` con verificación y ROLLBACK si algo no cuadra
(`mncsnastmcjdjxrehdep`):
- **`20261210000001_aptos_en_ficha.sql` (ANTES del deploy):** `properties.apto_credito boolean NULL`,
  `properties.apto_profesional boolean NULL` (NULL = sin definir). Heredan la RLS de `properties`.
- **`20261210000002_ficha_manda_trigger.sql` (DESPUÉS del deploy):** reemplaza la función, ahora
  `SECURITY DEFINER SET search_path = public` (escribe `property_listings`, que solo tiene política SELECT):
  - **Campos** (sin exigir `status='approved'`: hay avisos solo si la propiedad se publicó, y al volver de
    descartada `buildStatusPatch` deja `status='draft'`, lo que cortaría el envío en silencio): `titulo`,
    `descripcion`, `fotos`, `expensas`, `caracteristicas` (rooms, bedrooms, bathrooms, garages, age, floor,
    covered_area, total_area), `apto_credito`, `apto_profesional`. Listings ML/AP en `published` o `paused`.
  - **Estado:** si cambia `commercial_status` o el espejo `status` entra/sale de `'descartada'`, escribe
    `estado_objetivo = <estado efectivo>` (misma regla que `estadoComercialEfectivo`) en TODOS los listings ML/AP
    de la propiedad salvo `draft` (published, paused, closed, pending, publishing, failed). El que decide qué hacer
    es el worker (ver §3); el trigger solo anota.
  - Se quita la rama heredada `status IN ('sold','withdrawn')` → `needs_unpublish` (grep 2026-12-10: la app ya no
    escribe esos valores).

## 2. Módulos puros (lib/portals) — con tests
- **`datos-de-ficha.ts` (nuevo, compartido por alta y actualización)** — una sola traducción ficha → portal:
  - ML: `ROOMS, BEDROOMS, FULL_BATHROOMS, PARKING_LOTS, PROPERTY_AGE ("N años" / "A estrenar"),
    COVERED_AREA ("N m²"), TOTAL_AREA ("N m²")`, **`UNIT_FLOOR`** (piso de la unidad; solo categorías que lo
    tienen: depto y PH; PB = 0; subsuelos no se mandan) — corrige el bug actual que manda el piso a `FLOORS`
    ("Cantidad de pisos", verificado en `/categories/MLA401686/attributes`). `SUITABLE_FOR_MORTGAGE_LOAN` y
    `PROFESSIONAL_USE_ALLOWED` (`242085` Sí / `242084` No).
  - AP: los mismos ids que hoy usa `argenprop/mapping.ts`; `AptoCredito` top-level solo si la operación es VENTA
    (si no `PUB003`); `APTO_PROFESIONAL` solo DEPARTAMENTO/PH.
  - Valor NULL en la ficha → no se manda (no borra lo del portal).
  - **Título:** `tituloSugerido(p, {max})` (60 ML / 80 AP): recorta y, si está vacío, usa el sugerido. Un título
    largo escrito por otro camino (titular de IA en `guardarDescripcion`, CSV) nunca traba el envío.
  - **Texto ML:** la misma función que arma la descripción del alta (incluye el agregado "Recorrido virtual 360°"
    si el borrador usa tour), para que un cambio de texto no borre ese enlace.
  - `derivedAttributes` (ML) y el prellenado de AP pasan a usar este módulo.
- **`cambios-ficha.ts`:** campos nuevos → `CambiosMl` (con `descripcion` como campo aparte que el worker pasa a
  `enviarEdicion`) y `CambiosAp`.
- **Atributos ocultos admitidos:** lista blanca `['SUITABLE_FOR_MORTGAGE_LOAN','PROFESSIONAL_USE_ALLOWED']`
  (aceptados por `POST /items/validate` en casas, 2026-12-10) aplicada donde hoy se caen los `hidden`:
  `fetchCategoryAttributes` → `allowedAttributeIds` (alta y worker) y `validarIds` de `ml-aviso`.
- **Precedencia:** para los datos de la ficha, la ficha gana sobre los overrides guardados del asistente
  (`metadata.ml_attributes`, overrides de AP). Los asistentes escriben esos datos en la ficha.
- **`estado-portal.ts` (nuevo):** `decidirAccionEstado({portal, objetivo, listingStatus, marcas, vivo})` →
  `pausar | cerrar | reactivar | ap_estado(x) | republicar | nada | esperar`, con estas reglas:
  - Solo se reactivan avisos que la plataforma pausó/cerró POR ESTADO (`pausado_por_estado` /
    `cerrado_por_estado`); una pausa manual se respeta.
  - ML `not_yet_active`: `esperar` (reintenta el próximo tick; NO se delega en `needs_*_after_active`, y si
    existen, `processEstados` borra la marca opuesta al objetivo — así "manda el último" se cumple).
  - Idempotencia: si el vivo ya está como debe, `nada` (y se completan las marcas).
  - AP guarda su estado real en `metadata.ap_estado` (`reservado`/`vendido`/`suspendido`/`publicado`).
- **`editable-fields.ts`:** `title` (1–60, trim, NFC), `apto_credito` / `apto_profesional` (`true|false|null`).

## 3. Worker
- **Presupuesto de tiempo global:** el tick no arranca trabajo nuevo pasados 18 s; lotes chicos (estados 5,
  updates 5, publicaciones 5). Orden: estados → updates → publicaciones → resto.
- **Exclusión mutua:** toda operación sobre un listing (estados, updates, sincronizar, `ml-aviso`/`ap-aviso`,
  publicar) toma `reclamar_sync_listing` (con vencimiento). `processUpdates` deja de usar `update_in_progress`
  (marca sin vencimiento: un corte de Netlify trababa el aviso para siempre) y conserva `needs_update` hasta el
  éxito o el tope de intentos.
- **Metadata:** todas las escrituras del worker y de `ml-publish`/`portal-actualizacion` pasan a re-leer y fusionar
  solo sus claves (`fusionarMetadata`). `estado_objetivo` solo lo borra `processEstados`, y solo si sigue siendo
  el valor que ejecutó.
- **`processEstados` (nuevo):** lee el vivo, aplica `decidirAccionEstado`, actualiza `property_listings.status`
  (`paused`+`pausado_por_estado` / `closed`+`cerrado_por_estado` / `published`), evento `payload.origen='estado'`.
  Fallos en `metadata.estado_fallido` (clave propia), 3 intentos.
- **`processUpdates`:** incluye `paused`. En AP, después del PUT se vuelve a aplicar `metadata.ap_estado` si la
  sonda 0.2 muestra que el PUT lo cambia.
- **Volver a disponible desde cerrado (`republicar`):** el listing pasa a `pending` con `next_attempt_at=now()`,
  `attempts=0` y SIN las claves del ciclo anterior. `processPublishes`:
  - relee `commercial_status`/`status` justo antes de publicar; si no es disponible, no publica y deja
    `closed`+`cerrado_por_estado` (cubre "se reserva mientras se vuelve a publicar"; lo mismo en
    `ml-publish`/`ap-publish`, que devuelven 409 "La propiedad está {estado}");
  - AP: usa el `metadata.codigo` guardado (hoy `buildPublishOpts` devuelve `{}` para AP y el adaptador recalcula
    `apCodigo`: se corrige) y los overrides del asistente;
  - tras el éxito: metadata fusionada sobre una lectura nueva, `needs_picture_check` (ML), `ids_anteriores` con el
    id viejo y `syncPortalPropertyMap` en modo **agregar**.
- **`syncPortalPropertyMap`:** deja de borrar; dedup por `(portal, external_code)`. AP usa el `IdAviso` como
  `external_code` (como `ap-publish`).
- **Puesta al día (una vez):** `scripts/estados-a-portales.ts` en modo simulación lista cada aviso de propiedades
  hoy no disponibles (ej. Doblas 248 reservada) con la acción que tomaría; con el OK del dueño, `--commit` escribe
  `estado_objetivo`. Lo mismo para corregir `FLOORS`→`UNIT_FLOOR` en los avisos ya publicados (marca
  `cambios_ficha=['caracteristicas']`).

## 4. Rutas y UI
- **"Modificar ficha"** (`PropertyDetailsEditor`): Título (contador /60) y Apto crédito / Apto profesional
  (Sí / No / Sin definir). Ruta de edición existente con la lista blanca nueva (abogado 403).
- **"Editar datos del aviso"** (`ml-aviso`/`ap-aviso`): los campos que maneja la ficha quedan de solo lectura con
  "Se edita en Modificar ficha y se actualiza en los dos portales"; el resto sigue editable. Toman la reserva.
- **Visita, Sección 08:** apto crédito/profesional se heredan a las columnas al captar.
- **Ficha:** la franja "Revisar" suma `apto_en_conflicto`; las tarjetas de Difusión muestran "Actualizando el
  estado…" con `estado_objetivo`, y `estado_fallido` con su motivo y "Reintentar". `POST /portal-actualizacion`
  recibe `tipo: 'ficha' | 'estado'` y reencola lo que corresponde (acepta `closed` si el fallo es de estado).
- **Pausar/Reactivar manual** con la propiedad no disponible: Reactivar pide confirmación ("La propiedad está
  reservada").

## 5. Verificaciones antes de codear (sondas con `[TEST`)
- 0.1 AP: ¿un `PUT /v1/avisos` sobre un aviso `reservado`/`suspendido` le cambia el estado?
- 0.2 ML: `UNIT_FLOOR` con 0 en depto y PH por `POST /items/validate`.
- 0.3 ML: título y descripción editables en un aviso de inmuebles publicado (PUT con título nuevo).

## 6. QA (dos fases, por A14)
1. **Vista previa:** sin instalar el trigger, se escriben las marcas a mano en el listing de `[TEST FICHA MANDA]` y
   se llama a `/api/cron/publish-listings` DE LA VISTA PREVIA con el secreto; se verifica cada escenario en los
   portales. El worker VIEJO de producción también lee la base: ignora `estado_objetivo` (no lo conoce) pero
   limpiaría sin enviar un `needs_update` con campos nuevos. Por eso las marcas se escriben a los ~10 s de cada
   minuto (el cron de producción corre al segundo ~1) y se llama a la vista previa enseguida; si el viejo ganó la
   carrera (se ve porque la marca desaparece sin evento `updated`), se repite.
2. **Producción**, después del merge y del trigger: los escenarios automáticos de punta a punta con la misma `[TEST`.

## Riesgos
- Orden: columnas → código → trigger → puesta al día (con OK).
- Ningún mensaje a clientes. Cerrar en ML libera cupo (pack reutilizable).
