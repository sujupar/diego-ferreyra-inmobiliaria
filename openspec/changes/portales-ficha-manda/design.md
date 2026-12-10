# Diseño — portales-ficha-manda

## Lo que ya existe y se reusa
- Trigger `requeue_listings_on_update` (última versión: `20261111000001_requeue_sin_precio.sql`): al cambiar
  `photos`/`expensas` de una propiedad `status='approved'` marca `metadata.needs_update=true` y agrega el campo a
  `metadata.cambios_ficha` en los listings `published`.
- Worker `lib/portals/worker.ts` → `processUpdates`: lee el aviso VIVO, arma SOLO lo cambiado con
  `armarActualizacionMl` / `armarAvisoActualizado` (puros, testeados) y lo envía. Reintentos y
  `actualizacion_fallida` visible con "Reintentar" (`POST /portal-actualizacion`) a los 3 fallos.
- `CambiosMl`/`CambiosAp` ya aceptan `titulo`, `descripcion`, `valores` por atributo (usado por "Editar datos del
  aviso", PR #34).
- Reserva atómica `reclamar_sync_listing` / `liberar_sync_listing` (`20261111000002`).
- Adaptadores: ML `pause`, `cerrar`, `unpublish`; Argenprop `setEstado(codigo, 'reservado'|'vendido'|'suspendido'|'publicado'|…)`.
- ML pausar/cerrar desde `not_yet_active`: flags `needs_pause_after_active` / `needs_close_after_active` del worker.

## Base de datos — dos migraciones
`20261210000001_aptos_en_ficha.sql` (punto 1, ANTES del deploy: el código nuevo lee y escribe las columnas) y
`20261210000002_ficha_manda_trigger.sql` (punto 2, DESPUÉS del deploy). Aditivas. Se aplica con `scripts/apply-ficha-manda-pg.ts` dentro de una transacción que verifica y hace ROLLBACK si
algo no cuadra, contra `mncsnastmcjdjxrehdep`.
1. `properties.apto_credito boolean NULL`, `properties.apto_profesional boolean NULL` (NULL = sin definir). RLS: la
   tabla ya la tiene; las columnas la heredan. Sin índices (no se filtra por ellas).
2. `CREATE OR REPLACE FUNCTION requeue_listings_on_update()`:
   - Campos que viajan solos (`cambios_ficha`): `titulo` (title), `descripcion` (description), `fotos`, `expensas`,
     `caracteristicas` (rooms, bedrooms, bathrooms, garages, age, floor, covered_area, total_area), `apto_credito`
     (apto_credito), `apto_profesional`.
   - Alcance: listings `status IN ('published','paused')` (antes solo `published`): un aviso pausado por
     "Reservada" tiene que quedar al día para cuando se reactive.
   - Condición `NEW.status='approved'` se mantiene (solo propiedades captadas tienen avisos).
   - **Estado comercial:** si `OLD.commercial_status IS DISTINCT FROM NEW.commercial_status` (o el espejo
     `status` pasa a/desde `'descartada'`), escribe `metadata.estado_objetivo = <estado efectivo>` y
     `metadata.estado_objetivo_desde = now()` en los listings `published`, `paused` y — solo si el objetivo es
     `disponible` — `closed` que la plataforma cerró por estado (`metadata.cerrado_por_estado = true`). Manda el
     último: un nuevo cambio pisa el objetivo anterior. Se quita la rama vieja `status IN ('sold','withdrawn')` →
     `needs_unpublish` (valores que la app ya no escribe; verificado con grep antes de borrarla).
   - El trigger solo ANOTA; nunca llama a portales (sin red dentro de Postgres).
3. Carga inicial de apto crédito/profesional: NO va en la migración. La hace `scripts/cargar-aptos-desde-portales.ts`
   (modo `--commit`), que lee los avisos vivos: si los dos portales coinciden (o hay uno solo) copia el valor; si no
   coinciden deja NULL y anota `metadata.apto_en_conflicto = {ml, ap}` en los listings para la franja "Revisar".
   La carga se hace con el trigger activo pero los valores ya coinciden con el aviso → el envío no cambia nada.

Verificación (en el script de aplicación): columnas presentes; el trigger marca `cambios_ficha=['titulo']` al
cambiar `title` de una propiedad de prueba dentro de SAVEPOINT; `estado_objetivo` al cambiar `commercial_status`;
ROLLBACK de las pruebas.

## Módulos puros (lib/portals) — con tests
- `cambios-ficha.ts`: `CampoFicha` suma `titulo | descripcion | caracteristicas | apto_credito | apto_profesional`.
  `cambiosMlDesdeFicha`/`cambiosApDesdeFicha` traducen:
  - características → ML `ROOMS, BEDROOMS, FULL_BATHROOMS, PARKING_LOTS, PROPERTY_AGE ("N años"), FLOORS/UNIT_FLOOR?,
    COVERED_AREA ("N m²"), TOTAL_AREA ("N m²")` usando LOS MISMOS ids/unidades que `derivedAttributes` de
    `mercadolibre/mapping.ts` (se extrae a una función compartida para que publicar y actualizar no diverjan);
    Argenprop con los ids de `argenprop/mapping.ts` (misma extracción).
  - apto crédito → ML `SUITABLE_FOR_MORTGAGE_LOAN` (`242085`=Sí / `242084`=No), AP top-level `AptoCredito`
    (solo si la operación es VENTA; si no, se omite → evita `PUB003`).
  - apto profesional → ML `PROFESSIONAL_USE_ALLOWED`, AP `APTO_PROFESIONAL` solo DEPARTAMENTO/PH (si no, se omite).
  - Un valor NULL de la ficha no se manda (no borra lo que el portal tenga).
- `mercadolibre/edicion.ts`: hoy `armarActualizacionMl` filtra por el schema `raw` de la categoría excluyendo
  `hidden`. Se agrega una lista blanca `ATRIBUTOS_OCULTOS_ADMITIDOS = ['SUITABLE_FOR_MORTGAGE_LOAN',
  'PROFESSIONAL_USE_ALLOWED']` verificada con `POST /items/validate` (2026-12-10). Mismo cambio en el payload de
  alta (`propertyToMlPayload` + `allowedAttributeIds`).
- **Precedencia al publicar:** para los datos que maneja la ficha, la ficha gana sobre los overrides guardados del
  asistente (`metadata.ml_attributes`, overrides de AP). Caso Doblas: el override `PROPERTY_AGE=10` guardado ya no
  pisa los 17 de la ficha. El asistente, al guardar esos datos, los escribe en la ficha.
- `estado-portal.ts` (nuevo): `accionParaEstado(portal, estadoObjetivo, estadoListing, estadoVivo)` →
  `'pausar' | 'cerrar' | 'reactivar' | 'republicar' | 'ap:<estado>' | 'nada' | 'esperar'`. Tabla del proposal;
  `'esperar'` si ML está `not_yet_active` (se delega en los flags `needs_*_after_active` existentes). Idempotente:
  si el vivo ya está como debe, `'nada'`.

## Worker
- `processUpdates`: incluye listings `paused`. Usa `reclamar_sync_listing` además de la marca
  `update_in_progress` (hoy compiten con `/portales/sincronizar`).
- `processEstados` (nuevo, ANTES de `processUpdates`): toma hasta 5 listings con `metadata.estado_objetivo`,
  reserva con `reclamar_sync_listing`, lee el vivo, ejecuta `accionParaEstado`, actualiza `property_listings.status`
  (`paused` / `closed` + `cerrado_por_estado` / `published`), borra `estado_objetivo` SOLO si sigue siendo el mismo
  valor que se ejecutó (si cambió durante el envío, queda para el próximo tick) y escribe evento con
  `payload.origen='estado'`. Fallos: 3 intentos → `actualizacion_fallida` con el motivo (misma UI).
- `republicar` desde cerrado (vuelve a disponible): pone el listing en `status='pending'` con su metadata (borrador
  del asistente) → `processPublishes` lo publica como hoy (ML con `buildPublishOpts`; Argenprop con el
  `metadata.codigo` guardado → `publicarConCodigoLibre`). Ya actualiza `external_id`, `external_url` y el mapa de
  consultas (`syncPortalPropertyMap`, el viejo se conserva para que sigan llegando consultas del aviso anterior).
  Argenprop "vendido"/"suspendido" no es eliminado: vuelve con `setEstado('publicado')`, no se republica.

## UI
- `PropertyDetailsEditor` ("Modificar ficha"): campo Título (contador /60) y dos selectores Sí/No/Sin definir.
  `lib/properties/editable-fields.ts` suma `title` (1–60, trim) y `apto_credito`/`apto_profesional` (boolean|null).
- Visita, Sección 08: el apto crédito/profesional que hoy va a `portal_data.ap` pasa a escribir también las
  columnas al captar (`armarDatosDifusionDesdeVisita`).
- Ficha: franja "Revisar" existente (`AvisosDesincronizados`) suma el caso `apto_en_conflicto` ("MercadoLibre dice
  Sí, Argenprop dice No: elegí en Modificar ficha").
- Tarjetas de Difusión: si hay `estado_objetivo` pendiente → "Actualizando el estado en {Portal}…".

## Riesgos y cómo se cubren
- **Orden de despliegue:** columnas → código → trigger. El trigger va ENSEGUIDA del deploy. Con el trigger nuevo y el worker viejo, `leerCambiosFicha` ignora campos desconocidos y limpia la
  marca sin enviar (no rompe, pero pierde el envío) → por eso el trigger va después del deploy, no antes.
- **Ráfaga:** guardar la ficha con 5 campos genera UNA marca por listing (el trigger agrega a un array) → un envío.
- **Límite de tiempo de Netlify:** el worker procesa como mucho 5 estados + 10 updates por tick; cada uno son 1–3
  llamadas a un portal. Sin IA.
- **Mensajes a clientes / dinero:** ninguno. Cerrar en ML libera cupo (plan "Pack 60 plata", `quota_type:
  reusable`, verificado 2026-12-10).
- **Doble escritura del título:** los asistentes siguen escribiendo `title` en la ficha → ahora viaja al otro portal.
  Es el comportamiento buscado (una sola verdad).

## Pruebas
- Unit (vitest node, config acotada `vitest.ficha-manda.config.ts`): `cambios-ficha`, `estado-portal`,
  `editable-fields`, edición ML con atributos ocultos admitidos, precedencia ficha > override.
- Migración: verificaciones dentro del script de aplicación (SAVEPOINT + ROLLBACK).
- QA en la vista previa con una propiedad `[TEST FICHA MANDA]` publicada en los dos portales: cada escenario del spec.
