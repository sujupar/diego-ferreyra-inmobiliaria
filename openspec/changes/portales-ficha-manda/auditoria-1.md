# Auditoría 1 — `portales-ficha-manda` y `portales-republicacion-mensual`

Auditor 1, 2026-12-10. Revisé los dos changes (proposal, spec, design, tasks, preflight) contra el código de
`/Users/apple/Dev/wt-portales-auto` (rama de trabajo). No accedí a la red ni a la base: los hechos de producción
que se dieron por verificados no se re-verificaron. Las líneas citadas son del worktree a la fecha.

Solo hallazgos de peso. Severidad: **alta** = deja una propiedad sin aviso, duplica avisos, publica activo algo
reservado/vendido o hace que un escenario del spec no se cumpla; **media** = falla visible o divergencia que el
diseño no cubre; **baja** = afirmación falsa del diseño u otro riesgo acotado.

---

## A. `portales-ficha-manda`

### A1 (alta) — El trigger reacciona a CAMBIOS: Doblas 248 y todas las que YA están reservadas/vendidas/descartadas no se tocan
- **Qué está mal:** design §Base 2 marca `estado_objetivo` solo si `OLD.commercial_status IS DISTINCT FROM
  NEW.commercial_status`. Instalar la función no genera ningún UPDATE, así que una propiedad que hoy ya está
  reservada (Doblas 248) sigue publicada como disponible. La tarea 5.3 ("al activar el trigger, verificar que queda
  pausada/Reservado") y el preflight ("El primer encendido manda a Doblas 248 a Reservado") asumen un efecto que el
  diseño no produce.
- **Corrección:** agregar un paso explícito de puesta al día (script con modo simulación y `--commit`, no dentro de
  la migración) que escriba `estado_objetivo` en los listings `published`/`paused` de toda propiedad con
  `estadoComercialEfectivo ≠ 'disponible'`. La simulación tiene que listar cada aviso que se va a pausar, cerrar o
  suspender (las descartadas con avisos vivos pueden ser varias), y el dueño la aprueba antes del `--commit`.
  Corregir la tarea 5.3 y el preflight.

### A2 (alta) — Descarte y "volver de descartada" chocan con la condición `NEW.status='approved'`
- **Qué está mal:**
  1. El descarte escribe `status='descartada'` (`lib/properties/commercial-status.ts:165`; descarte en lote
     `app/(dashboard)/properties/page.tsx:565`). Si la rama de estado queda dentro del `IF NEW.status = 'approved'`
     (la función actual mete todo ahí, `20261111000001_requeue_sin_precio.sql:10`), el descarte nunca llega a los
     portales. El design no dice dónde va esa rama.
  2. Al volver de descartada a disponible, `buildStatusPatch` pone `status='draft'`
     (`commercial-status.ts:166`), no `'approved'`. Desde ahí: (a) la rama de campos del trigger deja de disparar
     para esa propiedad, así que la ficha deja de mandar sin avisar a nadie; (b) la republicación mensual la excluye
     para siempre, porque exige `status='approved'` (design de republicación, `elegirParaRepublicar`); (c) el
     escenario "Volver a disponible" sí republica (por `processPublishes`, que no mira `status`), así que el aviso
     queda vivo y desconectado.
- **Corrección:** la rama de estado tiene que ir fuera del `IF NEW.status='approved'` y condicionarse a que existan
  listings de ML/AP. Al volver de `descartada`, el patch tiene que restaurar el `status` anterior (`approved` si la
  propiedad estaba captada) en vez de `draft`, o el trigger y la elegibilidad tienen que usar "tiene listings"
  en lugar de `status='approved'`. Agregar un escenario: "descartada → disponible: la ficha sigue mandando".

### A3 (alta) — "Volver a disponible desde vendida" por `processPublishes`: el diseño atribuye al worker cosas que no hace
- **Qué está mal (design §Worker, "republicar desde cerrado"):**
  1. "Ya actualiza … el mapa de consultas (`syncPortalPropertyMap`…)": falso. `processPublishes` no llama al mapa
     (`lib/portals/worker.ts:458-478`); solo lo llaman las rutas `ml-publish`/`ap-publish` y `/portales`. El
     escenario "las consultas del aviso nuevo llegan al asesor" no se cumple.
  2. "El viejo se conserva": falso. `syncPortalPropertyMap` BORRA la fila anterior de la propiedad y el portal
     antes de insertar (`lib/portals/mapa-avisos.ts:37`).
  3. Pasar el listing a `status='pending'` no alcanza: el worker filtra `.lte('next_attempt_at', now)`
     (`worker.ts:396`). Un listing que alguna vez pasó por `failed` tiene `next_attempt_at = NULL`
     (`worker-logic.ts:48`), y `ml-publish` no lo repone (solo vale el DEFAULT del INSERT). Resultado: queda
     `pending` para siempre y la propiedad sin aviso, sin error visible.
  4. `mergedMeta = { ...listing.metadata, … }` (`worker.ts:457`) arrastra `cerrado_por_estado`,
     `actualizacion_fallida`, `needs_update`/`cambios_ficha`, `reemplaza_a`, etc. del aviso viejo, y escribe una
     foto de la metadata leída ANTES del publish: pisa marcas que el trigger haya escrito mientras tanto. Tampoco
     pone `needs_picture_check` (`ml-publish` sí lo pone, `ml-publish/route.ts:132`), y `attempts` no se reinicia,
     así que el backoff arranca gastado.
- **Corrección:** al reencolar, setear `next_attempt_at = now()`, `attempts = 0` y limpiar las claves del ciclo
  anterior. En `processPublishes`, tras el éxito: fusionar sobre una metadata leída de nuevo (como
  `metadataFinalTrasEnvio`), poner `needs_picture_check` en ML, guardar el id viejo en `ids_anteriores` y llamar
  al mapa (en AP con `avisoId` como `external_code`, como `ap-publish/route.ts:88`). Cambiar
  `syncPortalPropertyMap` para que NO borre la fila vieja (ver B4): hoy ningún camino la conserva.

### A4 (alta) — Una propiedad reservada se puede publicar activa (carrera estado ↔ listings `pending`/`publishing`/`draft`)
- **Qué está mal:** el trigger escribe `estado_objetivo` solo en listings `published`, `paused` y `closed` con
  `cerrado_por_estado`. Caso: disponible → el listing pasa a `pending` (A3) → se marca Reservada antes del tick. El
  listing `pending` no recibe el objetivo y `processPublishes` publica sin mirar `commercial_status`
  (`worker.ts:431-450`). Termina activo en ML con la propiedad reservada. Lo mismo pasa con un reintento `pending`
  de una publicación fallida y con `ml-publish`/`ap-publish` manuales, que tampoco miran el estado comercial. El
  escenario "Cambios seguidos" solo cubre reservada→disponible.
- **Corrección:** `processPublishes` (y las rutas de publicación) relee `commercial_status`/`status` justo antes
  de publicar. Si no es disponible, no publica y deja el listing `closed` con `cerrado_por_estado` (o `paused` con
  la marca equivalente, ver A11). Agregar el escenario "disponible → reservada mientras el aviso de ML se está
  volviendo a publicar".

### A5 (alta) — Las marcas `needs_pause_after_active`/`needs_close_after_active` rompen "manda el último" y la vuelta a disponible
- **Qué está mal:** el diseño delega `'esperar'` (ML `not_yet_active`) en esas marcas.
  1. Reservada (se pone `needs_pause_after_active`) → Disponible antes de que ML active el aviso. `processEstados`
     decide `'nada'`, pero nadie borra la marca, y `processPausesAfterActive` pausa el aviso cuando ML lo activa
     (`worker.ts:217-229`). Termina pausado: el escenario "Cambios seguidos" falla.
  2. Vendida estando en `not_yet_active`: `processClosesAfterActive` pone `status='closed'` sin
     `cerrado_por_estado` (`worker.ts:165-171`), así que al volver a Disponible el trigger no lo considera
     (solo toma `closed` con esa marca) y la propiedad queda sin aviso de ML.
- **Corrección:** `processEstados` es el dueño de esas marcas. Al cambiar el objetivo, borra la marca opuesta, y
  al delegar escribe `cerrado_por_estado`/`pausado_por_estado` en el mismo UPDATE. Otra opción: no delegar y que
  `processEstados` reintente solo mientras dure el `not_yet_active`. Agregar tests de las dos secuencias en
  `estado-portal`.

### A6 (alta) — El lock de `processUpdates` no vence: un corte de Netlify deja el aviso trabado para siempre
- **Qué está mal:** `processUpdates` cambia `needs_update` por `update_in_progress` (`worker.ts:311-319`) y vuelve a
  levantar solo `needs_update:true`. Si la función se corta (techo de Netlify) después del swap, el listing queda
  con `update_in_progress` y sin `needs_update`: nunca más se envía y no aparece `actualizacion_fallida`. Con este
  change el riesgo crece mucho. Cada update pasa a costar hasta 5 llamadas (leer el ítem, leer la descripción,
  atributos de la categoría, PUT del ítem, PUT de la descripción), y el tick corre 5 estados + 10 updates + 10
  publicaciones + la republicación sin presupuesto de tiempo. La carga inicial de aptos (5.2) y una regeneración
  masiva de descripciones encolan decenas de updates a la vez. El design dice "usa `reclamar_sync_listing`
  además de la marca `update_in_progress`": con eso se suma una reserva con vencimiento, pero la marca que se
  pierde sigue sin vencer.
- **Corrección:** usar SOLO `reclamar_sync_listing` (con vencimiento) como reserva, y dejar `needs_update:true`
  hasta el éxito o hasta el tope de intentos. Agregar al worker un presupuesto de tiempo global (por ejemplo, no
  arrancar trabajo nuevo pasados ~18 s) y bajar el lote por tick. Escenario/test: "se corta a mitad del envío → el
  próximo tick lo manda".

### A7 (media) — "Reintentar" y `actualizacion_fallida` no sirven para fallos de estado (ni de republicación)
- **Qué está mal:** `POST /portal-actualizacion` solo reencola `needs_update` con `fallida.cambios_ficha`
  (`app/api/properties/[id]/portal-actualizacion/route.ts:33-39`). Un fallo de `processEstados` que se guarde en
  `actualizacion_fallida` (design §Worker) reencola un update con `cambios_ficha=[]`, y `processUpdates` lo
  descarta sin enviar (`worker.ts:333-338`). El botón dice "Reintentar" y no reintenta nada. Además, update, estado
  y republicación usarían la misma clave: un fallo pisa el otro. La ruta también rechaza `status='closed'` (línea
  27), justo el estado de un cierre por venta que falló al reabrir.
- **Corrección:** guardar los fallos en claves separadas (`estado_fallido`, `republicacion.fallida`) o agregar un
  `tipo` a `actualizacion_fallida`. La ruta reencola según el tipo: el objetivo de estado con intentos en 0, o
  `republicacion.intentos=0`. La UI muestra el motivo de cada uno.

### A8 (media) — La descripción no está implementada en la ruta automática de ML, y la de la ficha borraría el enlace del recorrido
- **Qué está mal:** el design dice que "`CambiosMl`/`CambiosAp` ya aceptan `titulo`, `descripcion`". `CambiosMl` no
  tiene `descripcion` (`lib/portals/mercadolibre/edicion.ts:18`): en ML la descripción va por un PUT aparte, y el
  worker llama `enviarEdicion(id, body)` sin descripción (`worker.ts:347`). Además, al publicar con
  `mediaChoice='tour'`, `propertyToMlPayload` agrega "Recorrido virtual 360°: …" al final del texto
  (`mercadolibre/mapping.ts`, al final de la función). Mandar `properties.description` tal cual borra ese enlace
  del aviso.
- **Corrección:** una función compartida "texto del aviso ML desde la ficha" (el mismo fallback y el mismo
  agregado del recorrido) que usen el alta y la actualización. El worker compara contra la descripción leída
  (`leerAviso` ya la devuelve) y la pasa como tercer argumento de `enviarEdicion`. Agregar `'descripcion'` a
  `cambiados`. Test: aviso con recorrido + cambio de descripción → el enlace sigue.

### A9 (media) — Un título de más de 60 caracteres (o vacío) traba TODO el envío a ML
- **Qué está mal:** el límite de 1–60 está solo en "Modificar ficha". Otros escritores de `properties.title` no
  limitan nada: `guardarDescripcion` escribe el titular de la IA, pedido como "máximo 10 palabras" y no en
  caracteres (`lib/descripcion/servicio.ts:466`, `metodo-diego.ts:266`); también la carga CSV y el alta.
  `armarActualizacionMl` manda `title` crudo (`edicion.ts:79`). ML rechaza el PUT completo, y con él las fotos o
  características que viajaban en el mismo envío; a los 3 intentos queda en `actualizacion_fallida`. Con título
  vacío se manda `title:''`.
- **Corrección:** `cambiosMlDesdeFicha` arma el título con `tituloSugerido(p, {max: TITULO_MAX_ML})` (la misma
  regla del alta: recorta a 60 y, si está vacío, usa el sugerido), y `cambiosApDesdeFicha` con `TITULO_MAX_AP`.
  Validar también ≤60 en `guardarDescripcion`. Test con un título de 75 caracteres.

### A10 (media) — "Editar datos del aviso" (`ml-aviso`/`ap-aviso`) contradice "la ficha manda" y compite con el worker
- **Qué está mal:** esas rutas editan título, descripción y características POR PORTAL sin escribir la ficha (solo
  las expensas vuelven a la ficha: `ml-aviso/route.ts:101-106`, `ap-aviso/route.ts:108`) y sin
  `reclamar_sync_listing`. Con este change: (a) lo que se edite ahí diverge de la ficha y del otro portal, y el
  próximo cambio de la ficha lo pisa sin aviso; (b) en Argenprop el PUT reemplaza el aviso entero
  (`argenprop/edicion.ts:3-6`): si la ruta y `processUpdates` leen el vivo al mismo tiempo, gana el último y se
  pierde el otro cambio. El design no menciona estas rutas.
- **Corrección:** para los campos que maneja la ficha, la ruta escribe la ficha (y el trigger lo lleva a los dos
  portales) en vez de editar un solo portal, o esos campos quedan de solo lectura con "Se edita en Modificar
  ficha". En cualquier caso, la ruta toma `reclamar_sync_listing`. Agregarlo a tareas y a los escenarios.

### A11 (media) — `paused` es ambiguo: la vuelta a disponible reactiva pausas manuales, y Argenprop "reservado" vuelve a "suspendido"
- **Qué está mal:**
  1. Un aviso que el asesor pausó a mano (PATCH `ml-publish`/`ap-publish`) queda `paused`. Si la propiedad pasa
     por reservada → disponible, `processEstados` reactiva también ese aviso, que nadie pausó por estado.
  2. En Argenprop, `paused` hoy significa "suspendido": el cambio de tipo vuelve a suspender un aviso `paused`
     después de republicarlo (`sincronizar-portal.ts:544-551`). Con este change un aviso "reservado" también
     queda `paused`, y un cambio de tipo lo pasaría a "suspendido": se pierde el cartel "Reservado".
  3. Los botones manuales Pausar/Reactivar siguen funcionando con la propiedad reservada o vendida, y nada vuelve
     a aplicar el estado.
- **Corrección:** marcar `pausado_por_estado` (igual que `cerrado_por_estado`) y reactivar solo esos. Guardar
  `metadata.ap_estado` con el estado real de Argenprop y usarlo en `republicarAp` y en la idempotencia de
  `accionParaEstado`. Bloquear o advertir Reactivar cuando el estado comercial no es disponible.

### A12 (media) — Sin verificar: ¿un PUT de Argenprop sobre un aviso reservado o suspendido lo deja como estaba?
- **Qué está mal:** `processUpdates` pasa a incluir `paused`. En Argenprop eso es un PUT del aviso completo con
  `Publicacion:{Visible}` (`argenprop/edicion.ts:90`) sobre un aviso "reservado"/"suspendido". El código anota que
  el POST deja el aviso vigente (`sincronizar-portal.ts:541-543`); del PUT nadie lo midió. Si lo reactiva, cada
  cambio de ficha "des-reserva" el aviso.
- **Corrección:** sonda con `[TEST` (reservar → PUT de un título → leer `EstadoPublicacion`) antes de codear. Si el
  PUT cambia el estado, volver a aplicarlo después del PUT en `processUpdates`.

### A13 (media) — Piso: `FLOORS` vs `UNIT_FLOOR` sin decidir, y no se puede verificar
- **Qué está mal:** el design dice literalmente "`FLOORS/UNIT_FLOOR?`". Hoy `derivedAttributes` manda
  `property.floor` a `FLOORS` (`mercadolibre/mapping.ts:183`); en ML ese atributo es la cantidad de plantas, y el
  piso de la unidad es `UNIT_FLOOR`. Si se automatiza tal cual, cada cambio de piso pisa en ML un dato que quizás
  hoy está bien cargado, y `floor` admite negativos (`editable-fields.ts:51`). Ningún escenario del spec cubre el
  piso.
- **Corrección:** decidir el id con `GET /categories/{id}/attributes` y `POST /items/validate` (departamento y
  casa) antes de codear. Corregir también el alta. Agregar el escenario "cambiar el piso" con el valor esperado
  en cada portal, y definir qué pasa con PB y los subsuelos.

### A14 (media) — El QA en la vista previa no ejercita el worker nuevo
- **Qué está mal:** pg_cron le pega SOLO a la URL de producción (`publish-listings`, jobid 9). La vista previa
  comparte la base y no tiene cron, y el trigger se aplica "después del deploy" a producción. Así que en la
  tarea 6.1 o no hay trigger, o el que consume las marcas de la `[TEST FICHA MANDA]` es el worker VIEJO de
  producción. Ese worker limpia sin enviar los campos que no conoce (el riesgo 🔴 del preflight) y no ejecuta
  `processEstados`.
- **Corrección:** QA en dos fases. (1) En la vista previa, llamar a mano a la ruta de la vista previa
  (`/api/cron/publish-listings` con el secreto) después de escribir las marcas directamente en el listing de
  `[TEST`, sin instalar el trigger. (2) Después del merge y del trigger, repetir los escenarios automáticos contra
  producción, también con `[TEST`. Escribirlo así en tasks.

### A15 (baja) — Escrituras de metadata completas y leídas de antes pisan las marcas nuevas
- **Qué está mal:** `processPictureChecks` (`worker.ts:97,114,126`), `processPausesAfterActive`/`ClosesAfterActive`
  (`169,184,226,240`), `processPublishes` (`457-465`), el upsert de `ml-publish` (`route.ts:132-147`) y
  `portal-actualizacion` escriben la metadata entera leída segundos antes, con una llamada a ML de por medio.
  Ahora el trigger escribe `needs_update`/`estado_objetivo` por título, texto, características y estado: un
  `estado_objetivo` que cae en esa ventana se pierde, y la propiedad queda reservada con el aviso activo.
- **Corrección:** que esos puntos usen la misma relectura con fusión (`fusionarMetadata` sobre la fila recién
  leída) o un RPC que toque solo sus claves, como `reclamar_sync_listing`. Como mínimo, `estado_objetivo` no se
  puede borrar ni pisar fuera de `processEstados`.

### A16 (baja) — Afirmaciones del design que no coinciden con el código
- "`armarActualizacionMl` filtra … excluyendo `hidden`": falso. `escribibles` solo excluye `read_only`, `fixed` y
  los calculados (`edicion.ts:47-49`). Los ocultos se caen en `fetchCategoryAttributes` (`category-attributes.ts:42`),
  o sea en `allowedAttributeIds` de `buildPublishOpts` (`worker.ts:37-38`), en `ml-publish` y en `validarIds` de
  `ml-aviso`. La lista blanca va ahí.
- "Argenprop con el `metadata.codigo` guardado → `publicarConCodigoLibre`" en `processPublishes`: falso.
  `buildPublishOpts` devuelve `{}` para Argenprop (`worker.ts:30`) y el adaptador cae en `apCodigo(property)`
  (`argenprop/adapter.ts:166`); tampoco se usan los overrides del asistente de Argenprop.
- La función del trigger no es `SECURITY DEFINER` y `property_listings` solo tiene una política SELECT
  (`20260512000001_portal_listings_rls.sql`). Si algún escritor nuevo (visita, asistente) usara el cliente con el
  JWT del usuario, el UPDATE del trigger afectaría 0 filas sin error. Hacerla `SECURITY DEFINER` con
  `search_path` fijo, como pide CLAUDE.md.

---

## B. `portales-republicacion-mensual`

### B1 (alta) — Sin exclusión mutua entre pasos: el resto del sistema trabaja sobre un aviso cerrado o eliminado
- **Qué está mal:** `reclamar_sync_listing` se toma y se libera en cada tick. Entre `cerrar_viejo` y `guardar`, el
  listing sigue `published` con `external_id` apuntando al aviso cerrado (ML) o eliminado (Argenprop), y los demás
  procesos no miran `metadata.republicacion`:
  - `processEstados` (de `portales-ficha-manda`) corre ANTES en el mismo tick. Con objetivo disponible y vivo
    `closed` puede decidir `'republicar'` → `pending` → `processPublishes` publica OTRO aviso además del de la
    republicación: **duplicado**. Con objetivo reservada decide `'nada'` sobre el aviso cerrado y borra el
    objetivo; después la republicación publica el nuevo ACTIVO con la propiedad reservada (la elegibilidad se
    evaluó una sola vez, al elegir).
  - `processUpdates`: un cambio de ficha en esa ventana va contra el aviso cerrado, falla 3 veces y queda en
    `actualizacion_fallida`, y además no entra en la copia guardada en `metadata.republicacion.copia`. El aviso
    nuevo sale sin ese cambio.
  - `/portales/sincronizar`, `ml-aviso`/`ap-aviso` y `ml-publish` operan sobre el aviso viejo.
- **Corrección:** `metadata.republicacion` en curso funciona como reserva larga que TODOS respetan: `processEstados`
  y `processUpdates` dejan sus marcas para después y las rutas devuelven 409 "Renovando el aviso". Antes de
  `publicar_nuevo` se vuelve a leer `commercial_status`/`estado_objetivo`: si ya no es disponible, se guarda el
  listing como cerrado por estado en vez de publicar. Después de `guardar`, si quedó `needs_update` pendiente, se
  aplica sobre el aviso nuevo. Escenarios nuevos: "se reserva a mitad de la renovación" y "se edita la ficha a
  mitad de la renovación".

### B2 (alta) — ML: tras un corte entre el POST y la anotación del id nuevo, no hay forma de encontrar el aviso → duplicado
- **Qué está mal:** el design busca el nuevo en `ids_anteriores`/`metadata.republicacion.nuevo`, pero el id recién
  existe cuando ML responde. Si la función se corta entre la respuesta y el UPDATE, nada lo registra: el próximo
  tick publica otro (dos activos de la misma propiedad, justo lo que el spec prohíbe). Con relist pasa lo mismo si
  la respuesta se pierde.
- **Corrección:** mandar en el POST una marca propia y buscable (`seller_custom_field` = `listingId:token`) y, antes
  de reintentar `publicar_nuevo`, buscar `/users/{id}/items/search?seller_sku=…` (o el campo equivalente que se
  verifique en la sonda 1.1). Probarlo en QA cortando DESPUÉS del POST, no solo antes.

### B3 (alta) — Argenprop: `publicarConCodigoLibre`/`republicarAviso` pueden tomar el aviso VIEJO por el nuevo
- **Qué está mal:** con "ya existe", el código acepta un aviso vivo del mismo tipo como el recién creado
  (`argenprop/cambio-categoria.ts:165-167`). Eso es seguro en el cambio de tipo (el viejo tiene otro tipo); en la
  republicación mensual el tipo es el mismo. Si el `eliminado` no se aplicó o Argenprop todavía no lo refleja, se
  da por republicado el aviso viejo: se guarda `published` con `origen='republicacion'` y no se renovó nada.
  Tampoco sirve "lectura del código" para buscar el nuevo después de un corte: el código viejo devuelve el
  eliminado.
- **Corrección:** guardar el `IdAviso` viejo en `metadata.republicacion` y aceptar como "nuevo" solo un aviso vivo
  con `IdAviso ≠ viejo`. Si aparece el viejo vivo, volver a `cerrar_viejo`. Para retomar, leer el código siguiente
  (`partirCodigo`/`codigoNumero`), no el viejo. Test puro de los dos casos.

### B4 (alta) — Consultas e informe: el id viejo hoy se BORRA, y conservarlo todo rompe el informe
- **Qué está mal:**
  1. `syncPortalPropertyMap` borra la fila anterior (`mapa-avisos.ts:37`). El design dice "agrega el nuevo,
     conserva el viejo", pero la tarea 4.2 es solo "verificar": sin cambiar la función, el escenario "Consulta al
     aviso viejo" depende del fallback por dirección o título.
  2. El informe ya suma todos los avisos que conoce: `external_id` actual + filas del mapa
     (`lib/informes/fuentes/index.ts:58-69`). Hoy pierde el viejo por (1). Si se conserva todo, el mapa crece 12
     filas por año y portal, y la consulta usa `.limit(5)` sin `order` más `MAX_AVISOS_ML = 5`
     (`aviso-ml.ts:39,64`): elige avisos de hace meses y deja afuera el que cerró en el período. Cada aviso extra
     también gasta el cupo chico de `/vis/.../leads` (429).
  3. En Argenprop, el `external_code` del mapa es el `IdAviso` (`ap-publish/route.ts:88`), no el `Codigo`.
- **Corrección:** `syncPortalPropertyMap` con un modo "agregar" que no borre (la clave de dedup pasa a ser
  `external_code`). Guardar `ids_anteriores` con `desde` y `hasta`. El informe toma de ahí SOLO los ids cuyo
  intervalo se superpone con el período (`idsDeMercadoLibreEnPeriodo`) y deja de leer el mapa sin orden. Que el
  paso `guardar` reciba el `avisoId` para Argenprop.

### B5 (alta) — La QA y el encendido gradual se hacen con una configuración GLOBAL en la base de producción
- **Qué está mal:** `dias` tiene `CHECK (dias BETWEEN 7 AND 90)`: el "dias corto" de la tarea 6.1 es imposible.
  Además `dias`, la ventana y `activa` son globales: encender la configuración para probar la `[TEST REPUBLICAR]`
  la enciende para TODOS los avisos reales en el worker de producción (pg_cron le pega solo a producción, y la
  base es la misma). El design dice "`dias` de prueba vía SQL sobre una `[TEST`", cosa que una tabla de una sola
  fila no permite. La tarea 7.1 (`max_por_noche=1`) no elige "una sola propiedad": toma la más vieja real.
- **Corrección:** agregar `solo_propiedades uuid[] NULL` a la configuración (si no es NULL, solo esas son
  elegibles). Para la QA, retroceder `last_published_at` de la `[TEST` en vez de tocar `dias`. Encender primero
  con `solo_propiedades = {una elegida por el dueño}`. Llamar a mano a la ruta del cron de la vista previa para
  probar el código nuevo (ver A14).

### B6 (media) — Estado del listing durante la renovación y tras el tercer fallo sin definir; "Reintentar" no lo cubre
- **Qué está mal:** después de tres fallos en `publicar_nuevo`, el listing queda `published` con un `external_id`
  cerrado o eliminado: la tarjeta dice publicado, la ficha manda cambios a un aviso muerto y el informe lo cuenta.
  La tarea 4.4 pide que Reintentar resetee `republicacion.intentos`, pero la ruta solo conoce
  `actualizacion_fallida` y reencola `needs_update` (`portal-actualizacion/route.ts:33-39`). Además comparte esa
  clave con `portales-ficha-manda` (A7).
- **Corrección:** definir los estados en el spec: durante la renovación, `published` con `republicacion.paso`
  (bloqueando como en B1); tras el fallo, `failed` con `republicacion.fallida` y "No se pudo volver a publicar".
  Extender la ruta de Reintentar para ese tipo de fallo, con un escenario.

### B7 (media) — El tope por noche cuenta EVENTOS, y el spec cuenta PROPIEDADES
- **Qué está mal:** `max_por_noche` se cuenta con eventos `origen='republicacion'`, pero hay uno por portal (y
  también por fallo o reintento). Una propiedad en los dos portales consume 2: con tope 5 salen 2 o 3 propiedades
  por noche, y el escenario "12 → 5, 5, 2" falla. Tampoco está definido qué pasa si solo uno de los dos avisos
  tiene 30 días ("sus dos avisos" contra la elegibilidad por listing).
- **Corrección:** contar `property_id` distintos con evento `published` `origen='republicacion'` desde el inicio de
  la ventana. Decidir y escribir en el spec si se renuevan los dos avisos juntos o cada uno por su fecha.

### B8 (media) — Contradicción spec ↔ design sobre el interruptor apagado
- **Qué está mal:** el spec dice "Interruptor apagado → … el worker no llama a ningún portal por este motivo". El
  design (paso 1, "Retomar") continúa las renovaciones a medias a cualquier hora sin mirar `activa`. Es lo
  correcto (nunca dejar la propiedad sin aviso), pero el escenario del spec, tal como está escrito, es falso.
- **Corrección:** reescribir el escenario: "apagado → no se EMPIEZA ninguna renovación; una ya empezada se termina".

### B9 (media) — Copiar el aviso vivo: fotos de Argenprop sin verificar y chequeo de fotos de ML contra la ficha
- **Qué está mal:** `copiaDeAvisoAp` llama `armarAvisoRepublicado(..., [] /* fotos del vivo */)`, que reusa
  `aviso.Multimedia` (`cambio-categoria.ts:59-61`), o sea URLs alojadas por Argenprop. Nadie verificó que un POST
  nuevo las acepte o las vuelva a bajar, y la sonda 1.2 solo mide el código. En ML, `processPictureChecks`
  compara con la cantidad de fotos de la ficha (`worker.ts:108`), no con las del aviso copiado: si el vivo tenía
  otra cantidad, da un `picture_issues` falso, o uno real pasa por bueno.
- **Corrección:** ampliar la sonda 1.2 (cantidad y orden de fotos, características, AptoCredito, video). Si
  Argenprop no acepta sus propias URLs, usar las de la ficha. En ML, guardar en la metadata la cantidad esperada
  (la de la copia) para el chequeo de fotos.

### B10 (media) — La republicación queda al final de un tick sin presupuesto de tiempo
- **Qué está mal:** corre después de estados, updates, pausas, chequeo de fotos y publicaciones (hasta 25
  elementos con 1–5 llamadas cada uno, ver A6). Es lo primero que corta el techo de Netlify, y cada corte deja un
  paso a medias justo en el tramo más delicado (cierre o eliminación hecha, publicación pendiente).
- **Corrección:** presupuesto de tiempo global en el worker; arrancar un paso destructivo (`cerrar_viejo`) solo si
  queda margen para `publicar_nuevo` en el mismo tick, o mover `processRepublicaciones` antes de las colas
  masivas.

### B11 (baja) — Elegibilidad incompleta frente al resto de las marcas
- **Qué está mal:** "Copiar el VIVO" sin mirar `actualizacion_fallida` perpetúa un aviso desincronizado de la
  ficha, lo contrario de lo que busca `portales-ficha-manda`. Tampoco se excluyen `needs_pause_after_active`,
  `needs_close_after_active`, `needs_picture_check` ni `pausado_por_estado`/`cerrado_por_estado`.
- **Corrección:** sumar esas marcas a las exclusiones de `elegirParaRepublicar`, con test.
