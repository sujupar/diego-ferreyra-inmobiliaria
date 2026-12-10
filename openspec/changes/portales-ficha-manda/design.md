# Diseño — portales-ficha-manda (v4, tras las auditorías 1, 2 y 3)

Las secciones §7 y §8 MANDAN sobre lo anterior si algo no coincide.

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
  - Cada marca de campos incrementa `metadata.ficha_version` (ver §3, N1).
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
  (`metadata.ml_attributes`, overrides de AP). Por eso el paso Campos de los asistentes muestra esos datos de solo
  lectura con el enlace a Modificar ficha (ver §4), así nada de lo que cargue el asesor se descarta en silencio.
- **`estado-portal.ts` (nuevo):** `decidirAccionEstado({portal, objetivo, listingStatus, marcas, vivo})` →
  `pausar | cerrar | reactivar | ap_estado(x) | republicar | nada | esperar`, con estas reglas:
  - Solo se reactivan avisos que la plataforma pausó/cerró POR ESTADO (`pausado_por_estado` /
    `cerrado_por_estado`); una pausa manual se respeta.
  - ML `not_yet_active`: `esperar` (reintenta el próximo tick; NO se delega en `needs_*_after_active`, y si
    existen, `processEstados` borra la marca opuesta al objetivo — así "manda el último" se cumple).
  - Idempotencia: si el vivo ya está como debe, `nada`. Las marcas `*_por_estado` se escriben SOLO cuando la
    plataforma ejecutó la acción; si el aviso ya estaba pausado/cerrado a mano, no se marca y no se reactiva después.
  - AP guarda su estado real en `metadata.ap_estado` (`reservado`/`vendido`/`suspendido`/`publicado`).
- **`editable-fields.ts`:** `title` (1–60, trim, NFC), `apto_credito` / `apto_profesional` (`true|false|null`).

## 3. Worker
- **Presupuesto de tiempo:** UNA constante `TECHO_TICK_MS` en `worker.ts`, fijada después de MEDIR el techo real
  de Netlify (tarea 0.4: loguear la duración de cada tick y forzar uno largo en la vista previa; `maxDuration` no
  aplica en Netlify). Ningún paso arranca si lo que le queda al tick no alcanza para su peor caso. Orden único del
  tick, para los dos changes: renovaciones a medias → estados → updates → publicaciones → empezar renovación →
  resto. Lotes de 5.
- **Exclusión mutua:** toda operación sobre un listing (estados, updates, sincronizar, `ml-aviso`/`ap-aviso`,
  publicar) toma `reclamar_sync_listing` (con vencimiento). `processUpdates` deja de usar `update_in_progress`
  (marca sin vencimiento: un corte de Netlify trababa el aviso para siempre). Para saber si la ficha cambió
  DURANTE el envío, el trigger incrementa `metadata.ficha_version`; el worker anota la versión que tomó y, al
  terminar, fusiona sobre una lectura fresca: si la versión sigue igual limpia `needs_update`/`cambios_ficha`; si
  cambió, los deja para el próximo tick (`metadataFinalTrasEnvio` pasa a comparar versiones, no la marca).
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

## 6. QA (dos fases, por A14 y N14)
1. **Vista previa:** con el filtro `solo` de la vista previa (§8) = la `[TEST FICHA MANDA]` (§8), sin instalar el trigger: se
   escriben las marcas a mano en sus listings y se llama a `/api/cron/publish-listings` de la VISTA PREVIA. Para que
   el worker viejo de producción no tome la `[TEST`, sus listings en `pending` llevan `next_attempt_at` en el futuro
   (el worker filtrado los toma igual) y las marcas de campos se escriben solo con claves que el worker viejo no
   procesa (`estado_objetivo`) o con la `[TEST` sin `needs_update` hasta el instante de llamar.
2. **Producción**, después del merge y del trigger: los escenarios automáticos de punta a punta con la misma `[TEST`.

## Riesgos
- Orden: columnas → código → trigger → puesta al día (con OK).
- Ningún mensaje a clientes. Cerrar en ML libera cupo (pack reutilizable).

## 7. Correcciones de la auditoría 2

- **Publicar sin duplicar (N2):** `processPublishes` deja de usar `status='publishing'` como reserva: toma
  `reclamar_sync_listing` (vence a los 3 min) y anota `metadata.publicacion = {token, desde}` antes de llamar al
  portal. ML: el POST lleva `seller_custom_field = pub:<listingId>:<token>`; si un intento anterior quedó a medias,
  antes de publicar se busca el aviso por esa marca (o, si la sonda 0.5 muestra que no se puede buscar, entre los
  activos de la cuenta con el mismo título creados después de `desde`) y se adopta en vez de crear otro. AP: se lee
  el código y se adopta un aviso vivo con `IdAviso` distinto del último conocido. Un listing que quedó en
  `publishing` por el código viejo vuelve a `pending` en el deploy.
- **Tabla de estados (N12, N13, N16):**
  | Portal | Objetivo | Acción | `status` del listing | Marca |
  |---|---|---|---|---|
  | ML | reservada | pausar | paused | pausado_por_estado |
  | ML | vendida / dada de baja / descartada | cerrar | closed | cerrado_por_estado |
  | ML | disponible | paused+marca → reactivar; closed+marca → republicar | published / pending | se borra |
  | AP | reservada | estado `reservado` | paused | pausado_por_estado, ap_estado |
  | AP | vendida (venta) / vendida (alquiler) | `vendido` / `alquilado` | paused | pausado_por_estado, ap_estado |
  | AP | dada de baja / descartada | `suspendido` | paused | pausado_por_estado, ap_estado |
  | AP | disponible | paused+marca → `publicado`; closed+marca (eliminado) → republicar | published / pending | se borra |
  | ambos | cualquiera, listing `failed` o `draft` | nada (se limpia el objetivo) | sin cambio | — |
  | ambos | cualquiera, listing `pending` | se aplica al publicar (relectura del estado) | — | — |
  `processUpdates` no hace PUT a avisos de AP en `vendido`/`alquilado`/`suspendido` (solo `reservado` y
  `publicado`); en `reservado`, reaplica `ap_estado` si la sonda 0.1 muestra que el PUT lo cambia.
- **Acciones manuales (N4):** las rutas que cambian estado (ML PATCH/DELETE `ml-publish`, AP PATCH `ap-publish`,
  plan B y `republicarAp` de `sincronizar-portal`) fusionan `ap_estado` con el estado real que dejaron y borran
  `pausado_por_estado`/`cerrado_por_estado`. `republicarAp` reaplica `ap_estado` en vez de suspender siempre.
- **Salir de descartada (N5):** `buildStatusPatch` restaura `status='approved'` si la propiedad cumple
  `evaluarCaptacion` (`lib/properties/captacion.ts`); si no, `draft` como hoy. Así vuelven Difusión, Informes y la
  landing.
- **Mapa de consultas (N6):** en modo agregar, la fila nueva hereda `assigned_to` (quien MUESTRA, PR #68) de la fila
  del id anterior del mismo listing; solo sin fila anterior usa `property.assigned_to`.
- **`ids_anteriores` (N7):** lo escribe TODO camino que cambia `external_id`: plan B de ML (`finalizarReemplazo`),
  `ml-publish`, `processPublishes` y la republicación.
- **Asistentes (N8):** el autoguardado de `ml-preview`/`ap-preview` deja de escribir título y descripción en la
  ficha en cada "Siguiente": los guarda en el borrador y los pasa a la ficha recién al PUBLICAR, con el aviso
  "Esto cambia el título y el texto en los dos portales". El orden de fotos sigue como hoy (la ficha ya es la única
  lista). Características y aptos en el paso Campos: solo lectura con enlace a Modificar ficha.
- **Piso viejo (N10):** si el `FLOORS` vivo es igual al `floor` de la ficha (lo escribió la plataforma), se vacía
  (`ML_VALOR_VACIO`) en todas las categorías. En casas no se manda piso.
- **Primer envío de características (N11):** la simulación de la puesta al día lista, por aviso y por campo, el
  valor vivo y el de la ficha (reusa `diferencias-con-ficha`); el dueño aprueba con eso a la vista. El proposal lo
  avisa: la primera edición de una característica alinea las ocho.
- **0 y vacío (N17):** 0 se manda como "0" (cocheras, baños, dormitorios, ambientes; antigüedad 0 = "A estrenar").
  Un dato vacío en la ficha NO borra lo que tenga el portal (regla escrita en el spec).
- **Atributos ocultos (N18):** lista blanca ∩ atributos crudos de la categoría (`getRawAttributes`).
- **Aislamiento de la QA (N14):** env var el filtro `solo` de la vista previa (§8) (solo en la vista previa; en producción se
  ignora si `CONTEXT=production`): con valor, TODAS las colas del worker se limitan a esas propiedades. Para que el
  worker viejo de producción no tome la `[TEST` en `pending`, durante la fase 1 su `next_attempt_at` va en el futuro
  y el worker filtrado de la vista previa lo toma igual.

## 8. Correcciones de la auditoría 3

- **Avisos de AP en vendido/alquilado/suspendido (C1):** la consulta de `processUpdates` EXCLUYE esos listings
  (`ap_estado` en esos valores) en vez de traerlos y saltearlos, así no ocupan el lote. La marca `needs_update` y
  `cambios_ficha` se CONSERVAN: cuando `processEstados` los vuelve a `publicado`, el cambio pendiente sale en el tick
  siguiente.
- **No duplicar al retomar una publicación (C2):** al buscar el aviso de un intento anterior se miran TODOS los
  estados del ítem (`active`, `paused`, `not_yet_active`, `under_review`, `inactive`), no solo los activos. Además,
  un intento no se repite antes de 5 minutos desde `publicacion.desde`. Si la búsqueda encuentra más de un candidato,
  se frena y queda fallido para revisión.
- **Salir de descartada (C3):** columna nueva `properties.status_antes_de_descartar text NULL` y un trigger
  `BEFORE UPDATE OF status` (solo modifica `NEW`, sin escribir otra tabla) que la llena cuando `status` pasa a
  `'descartada'` desde OTRO valor (`OLD.status IS DISTINCT FROM 'descartada'`; descartar dos veces no la pisa) — cubre la ficha, el descarte en lote (`app/(dashboard)/properties/page.tsx`) y cualquier otro
  camino. Va en la migración de columnas (antes del deploy; inocuo con el código viejo). Al volver de descartada,
  `buildStatusPatch` restaura ese valor (o `draft` si es NULL, como hoy); la ruta lo lee junto con el estado
  comercial. Test: approved → descartada → disponible = approved.
- **Informe y avisos conectados a mano (C4):** filas del mapa de la propiedad con `notes IS NULL OR notes <>
  'property:<id>'`.
- **Aislamiento del worker en la vista previa (C6 + D1):** se decide por el HOST del pedido que llega a
  `/api/cron/publish-listings` (`new URL(req.url).host`), no por variables de entorno (`NEXT_PUBLIC_APP_URL` vale la
  URL de producción también en las vistas previas porque arma enlaces para clientes). Host `inmodf.com.ar` (el que
  usa el job de pg_cron, verificado) → worker completo. Cualquier otro host → el worker SOLO procesa las propiedades
  que vengan en el parámetro `solo=<uuid,uuid>` (la ruta ya exige el secreto del cron); sin el parámetro, responde
  sin procesar nada. Así no hace falta cargar ninguna variable nueva en Netlify. Al empezar la fase 1 se comprueba:
  llamada a la vista previa sin `solo` → 0 listings procesados.
- **`publishing` viejos (C7):** consultado el 2026-12-10: hay 0 listings en `publishing`. Igual, el deploy los cuenta
  y, si hubiera alguno, se revisan a mano antes de pasarlos a `pending`.
- **Tarea 3.1:** el presupuesto es `TECHO_TICK_MS` medido (0.4), no 18 s.

## 9. Resultados de las sondas (2026-12-10, con `[TEST SONDAS]`, avisos cerrados al terminar)

- **0.1 AP:** `PUT /v1/avisos` sobre un aviso `RESERVADO`, `VENDIDO`, `SUSPENDIDO` y `ALQUILADO` cambia el título y
  NO toca `EstadoPublicacion`; `publicado` lo devuelve a `VIGENTE`. Consecuencia: **no se reaplica `ap_estado`
  después de un PUT, y `processUpdates` NO excluye a los avisos de AP en ningún estado** (anula la exclusión de C1:
  menos piezas; el cambio sale aunque el aviso esté oculto, así queda listo cuando vuelva).
  Ojo: el aviso recién publicado no trae `AptoCredito` y el PUT lo deja en `false` — con el apto en la ficha,
  `datos-de-ficha` lo manda explícito.
- **0.2 ML:** `UNIT_FLOOR` = 0 y = 4 aceptados por `POST /items/validate` en depto (MLA401686) y PH (MLA105182).
  `PARKING_LOTS` es **obligatorio** en depto: sin cocheras en la ficha, el alta falla → `datos-de-ficha` manda
  `PARKING_LOTS = 0` cuando la ficha tiene 0, y el asistente lo sigue pidiendo si está vacío.
- **0.3 ML:** `PUT /items/{id}` con `title`, `PUT /items/{id}/description`, `UNIT_FLOOR`, `FLOORS=""` (lo borra) y
  `SUITABLE_FOR_MORTGAGE_LOAN` funcionan, **también en `not_yet_active`** (el aviso estuvo >3 min en revisión).
  ML **reescribe las mayúsculas del título** (`[TEST SONDAS] Depto 2 amb` → `[test Sondas] Depto 2 Amb`):
  la comparación de título vivo vs ficha es sin distinguir mayúsculas/acentos de caja, o el worker reenvía siempre.
- **0.5 ML:** `seller_custom_field` se acepta al crear y al editar, pero **no se puede buscar** (`seller_sku`,
  `sku` y `seller_custom_field` no filtran). `GET /users/{id}/items/search?q=<título>` SÍ encuentra el aviso,
  incluso en `not_yet_active`. Adopción (§7 N2 / C2): buscar por `q=<título enviado>`, leer los candidatos con
  `GET /items?ids=` y adoptar solo el que tenga `seller_custom_field` igual a la marca del intento.
- **0.4 (techo de Netlify):** pendiente, se mide en la vista previa del PR.

## 10. Decisiones al implementar la fase 3 (2026-12-10)

- **Cambio de tipo con el aviso oculto por estado (corrige §7 N4 para este camino):** el plan B de ML y la
  republicación de AP **conservan** `pausado_por_estado`. El aviso nuevo sigue oculto por la misma razón (ej.
  la propiedad sigue reservada); si se borrara la marca, al volver a disponible no se reactivaría solo. En AP,
  el aviso republicado vuelve al estado que tenía (`metadata.ap_estado`: reservado, vendido, alquilado o
  suspendido), no siempre a suspendido. Las rutas manuales de pausar/reactivar SÍ borran las marcas (ahí la
  persona toma el control).
- **`ids_anteriores` y mapa heredado** en plan B, republicación de AP, asistentes y worker
  (`lib/portals/ids-anteriores.ts`, `syncPortalPropertyMap(..., { idAnterior })`).
- **Alta sin duplicar en AP:** no hace falta buscar: el alta con el mismo Codigo ya actualiza el aviso vivo
  (`publicarConCodigoLibre`). En ML se busca por título y se adopta solo el que tiene la marca del intento.
- **Handler viejo de Netlify (`netlify/functions/publish-listings.mts`):** corría el worker completo sin pedir
  el secreto, también en las vistas previas (que usan la base de producción). Queda respondiendo 410 sin hacer
  nada.
- **Host:** la ruta del cron usa `x-forwarded-host` (o el host de la URL). Después del deploy se verifica que la
  llamada de pg_cron responda `alcance: "completo"`.
- **`TECHO_TICK_MS = 20 s` es provisorio** hasta medir la sonda 0.4 en la vista previa.
