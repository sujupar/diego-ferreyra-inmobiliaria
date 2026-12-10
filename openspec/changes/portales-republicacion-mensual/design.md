# Diseño — portales-republicacion-mensual

## Base de datos — `20261210000003_republicacion_config.sql` (antes del deploy)
- Tabla `portal_republicacion_config` (fila única `id boolean PRIMARY KEY DEFAULT true CHECK (id)`): `activa boolean
  NOT NULL DEFAULT false`, `dias integer NOT NULL DEFAULT 30 CHECK (dias BETWEEN 7 AND 90)`, `hora_desde smallint
  DEFAULT 3`, `hora_hasta smallint DEFAULT 6` (CHECK 0–23, desde < hasta), `max_por_noche smallint DEFAULT 5 CHECK
  (1–20)`, `updated_at`. Se inserta la fila con `activa=false`.
- RLS: habilitada; SELECT para `is_operations_user()`; sin INSERT/UPDATE/DELETE para `authenticated` (solo
  service_role). Sin índices (una fila).
- Verificación con `scripts/apply-republicacion-config-pg.ts` (SELECT de la fila, `activa=false`, RLS activa).
- Sin columnas nuevas en `property_listings`: el estado del proceso vive en `metadata.republicacion` y la historia de
  ids en `metadata.ids_anteriores` (`[{id, url, hasta}]`), escritos con `fusionarMetadata` (re-lee y fusiona solo sus
  claves).

## Módulo puro `lib/portals/republicacion.ts` (tests)
- `estaEnVentana(ahora, cfg)` en America/Argentina/Buenos_Aires.
- `elegirParaRepublicar(listings, propiedades, cfg, ahora, yaHechasEstaNoche)` → como mucho UNA propiedad (sus dos
  avisos), la de `last_published_at` más vieja entre las elegibles: listing `published`, portal ML/AP, propiedad
  `commercial_status='disponible'` y `status='approved'`, `last_published_at <= ahora - dias`, sin
  `needs_update`, `estado_objetivo`, `sync_en_curso` vigente, `reemplazo_pendiente` ni `republicacion` en curso.
  Respeta `max_por_noche` contando eventos `origen='republicacion'` desde el inicio de la ventana de hoy.
- `siguientePaso(estado)`: máquina `copiar → cerrar_viejo → publicar_nuevo → guardar → listo`, y `reintentar` con
  `intentos` (tope 3 → `fallida`).
- `copiaDeAvisoMl(itemVivo, descripcion)` → body de `POST /items`: `title, category_id, price, currency_id,
  listing_type_id, buying_mode, condition, available_quantity, channels, location, attributes` (sin read_only,
  calculados, `hidden` salvo los admitidos), `pictures: [{id}]` (reusa las fotos ya procesadas por ML, mismo orden),
  `video_id`. La descripción va después por `POST /items/{id}/description`.
- `copiaDeAvisoAp(avisoVivo, idAnunciante)` → `armarAvisoRepublicado(aviso, {mismo tipo/subtipo}, todas sus
  características, [] /* fotos del vivo */, …)` (función existente).
- `idsDeMercadoLibreEnPeriodo(listing, desde, hasta)` para el informe.

## Verificación previa (tarea 1, con un aviso `[TEST`)
MercadoLibre tiene `POST /items/{id}/relist` (republicar un cerrado). Se prueba con un `[TEST` si en inmuebles copia
descripción, fotos y atributos. Si funciona entero, el paso `publicar_nuevo` de ML usa relist; si no, la copia
`copiaDeAvisoMl`. La decisión y la evidencia quedan en `auditoria.md`. El orden es SIEMPRE cerrar el viejo primero
(relist lo exige y evita dos avisos activos iguales, que ML trata como duplicados); el hueco es de segundos y de
madrugada.

## Worker — `processRepublicaciones` (al final del tick, después de publicar)
1. Retomar: listings con `metadata.republicacion.paso` distinto de `listo`/`fallida` → continuar ese paso, a
   cualquier hora (una propiedad nunca queda sin aviso esperando la noche).
2. Si `config.activa` y en ventana: `elegirParaRepublicar` → para cada aviso de esa propiedad, con
   `reclamar_sync_listing`:
   - `copiar`: leer el vivo y guardar la copia armada en `metadata.republicacion.copia` (así un corte posterior no
     depende de un aviso que ya se cerró).
   - `cerrar_viejo`: ML `cerrar` (si ya está cerrado, seguir); AP `setEstado(eliminado)` (si 404, seguir).
   - `publicar_nuevo`: ML relist/copia + descripción; AP `publicarConCodigoLibre` (código guardado → siguiente libre).
     Antes de publicar se busca si ya existe el nuevo (ML: `ids_anteriores`/`metadata.republicacion.nuevo`; AP: lectura
     del código) para no duplicar tras un corte.
   - `guardar`: `external_id`, `external_url`, `last_published_at=now()`, `metadata.aviso_id`/`codigo` (AP),
     `ids_anteriores += {id viejo, url, hasta: now}`, `needs_picture_check` (ML), `syncPortalPropertyMap` (agrega el
     nuevo, conserva el viejo), evento `published` `origen='republicacion'`.
3. Fallo: `intentos+1`; al 3º → `actualizacion_fallida` con "No se pudo volver a publicar: <motivo>" (UI existente
   con "Reintentar", que pone `intentos=0`) y evento `failed`.
Límite de tiempo: una propiedad por tick (≤ 8 llamadas a portales); sin IA.

## Consumidores a tocar
- `lib/informes/fuentes/index.ts`: suma visitas de `idsDeMercadoLibreEnPeriodo` (viejo + nuevo), no solo el actual.
- `lib/integrations/portal-inquiries` / `portal_property_map`: ya resuelve por código guardado en el mapa; verificar
  con una consulta de prueba al id viejo (QA).
- `app/api/admin/portal-health`, `lib/descripcion/servicio.ts`, `lib/marketing/portal-description-bridge.ts`: leen
  `external_id` actual → siguen funcionando (grep hecho 2026-12-10).
- UI de Difusión: "Publicado el · se renueva el" (`last_published_at + dias`) y fallo de republicación.

## Riesgos
- Duplicado si se corta entre publicar y guardar → paso `publicar_nuevo` busca el nuevo antes de crear otro.
- Avisos editados a mano en el portal: se copia el VIVO, así que lo corregido a mano se conserva.
- Interruptor apagado por defecto; se enciende con UNA propiedad (`dias` de prueba vía SQL sobre una `[TEST`).
