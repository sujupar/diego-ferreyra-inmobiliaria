# Auditoría 2: `portales-ficha-manda` y `portales-republicacion-mensual` (diseños v2)

Auditor 2, 2026-12-10. Revisé proposal, spec, design, tasks y preflight de los dos changes, la auditoría 1 y el
código del worktree `/Users/apple/Dev/wt-portales-auto` (commit `b646a749`). No tuve acceso a la red ni a la base.
Los hechos de producción que se me pasaron como verificados no los volví a verificar.

Uso la misma escala que el auditor 1. **Alta**: deja una propiedad sin aviso, duplica avisos, publica activo algo
que no está disponible, provoca envíos sin fin o hace que un escenario del spec no se cumpla. **Media**: una falla
visible o una divergencia que el diseño no cubre. **Baja**: una afirmación falsa del diseño u otro riesgo acotado.

---

## 1. Estado de los hallazgos de la auditoría 1

**Resumen: 20 resueltos, 7 a medias, 0 sin resolver.**

| # | Veredicto | Dónde lo resuelve la v2 / qué falta |
|---|---|---|
| A1 | Resuelto | design §3, "Puesta al día (una vez)"; tasks 6.5; Requirement "Puesta al día". El preflight sigue diciendo "El primer encendido manda a Doblas 248 a Reservado" (ver N15). |
| A2 | **A medias** | design §1: la rama de campos y la de estado ya no exigen `approved`, y la elegibilidad de la republicación tampoco. Pero `buildStatusPatch` sigue poniendo `status='draft'`, y con eso la ficha esconde Difusión, la landing se cae y el fallo queda invisible (N5). |
| A3 | Resuelto | design §3, "Volver a disponible desde cerrado": `next_attempt_at`, `attempts=0`, metadata fusionada, `needs_picture_check`, `ids_anteriores` y mapa en modo agregar. Queda abierto el lock `publishing` (N2). |
| A4 | Resuelto | design §3: `processPublishes` relee el estado; tasks 3.5 y 3.7 (409); escenario "Se reserva mientras se vuelve a publicar". |
| A5 | Resuelto | design §2 `estado-portal`: `esperar` en lugar de delegar, y se borra la marca opuesta. El preflight sigue diciendo "se delega en los flags existentes" (N15). |
| A6 | **A medias** | design §3, "Exclusión mutua": solo `reclamar_sync_listing`, presupuesto de 18 s y lotes de 5. Pero conservar `needs_update` durante el envío rompe la detección de "re-marcado" de `metadataFinalTrasEnvio` (N1), y los presupuestos de los dos designs se contradicen (N9). |
| A7 | Resuelto | `estado_fallido` es una clave propia, `republicacion_fallida` también, y `portal-actualizacion` recibe `tipo` (tasks 3.9 y 4.6 de la republicación). |
| A8 | Resuelto | design §2: `datos-de-ficha.ts` arma el texto ML con el agregado del recorrido, y la descripción va como tercer argumento de `enviarEdicion`. |
| A9 | Resuelto | design §2: `tituloSugerido(p,{max})` (60 para ML, 80 para AP). |
| A10 | Resuelto | design §4 y tasks 3.8: los campos de la ficha quedan de solo lectura (400) y se toma la reserva. |
| A11 | **A medias** | Resuelve `pausado_por_estado` y la confirmación de Reactivar. Pero `republicarAp` en `sincronizar-portal.ts:548` sigue llamando `suspender` sin mirar `ap_estado` (ninguna tarea lo toca), y las rutas manuales dejan `ap_estado` y `pausado_por_estado` viejos (N4). |
| A12 | Resuelto | Sonda 0.1 y reaplicar `ap_estado` en tasks 3.2. El design §3 cita "la sonda 0.2", pero la que corresponde es la 0.1. |
| A13 | **A medias** | Se decidió `UNIT_FLOOR`, con sonda 0.2 y escenario. Pero el `FLOORS` equivocado de los avisos ya publicados no se borra nunca (N10). |
| A14 | **A medias** | design §6 con dos fases. La fase 1 no queda aislada: el worker de la vista previa procesa TODOS los listings reales, y `processPublishes` del worker viejo de producción le gana el `pending` de la `[TEST` (N14). |
| A15 | Resuelto | design §3, "Metadata", y tasks 3.3. |
| A16 | Resuelto | tasks 2.4 (lista blanca donde se caen los `hidden`), 3.5 (código AP guardado) y design §1 (`SECURITY DEFINER`). |
| B1 | Resuelto | design de la republicación §2 (reserva larga que todos respetan) y §4 (relectura antes de `publicar_nuevo`). Quedan consumidores sueltos (N20). |
| B2 | **A medias** | §4 busca por `seller_custom_field`, pero no hay plan si la sonda 1.1 muestra que ML no permite buscar por esa marca: "recién ahí publicar" pasaría a ser publicar a ciegas. Además, el mismo hueco existe en `processPublishes` de ficha-manda (N2). |
| B3 | Resuelto | §4: solo se acepta un aviso vivo con `IdAviso ≠ viejo`. Con `siExisteVivo` haciendo esa comparación, `publicarConCodigoLibre` cubre tanto el código igual como el siguiente. |
| B4 | Resuelto | Mapa en modo agregar, `ids_anteriores` con `desde`/`hasta`, `idsDeMercadoLibreEnPeriodo` y `IdAviso` para AP. Aparecen consumidores nuevos (N6, N7). |
| B5 | Resuelto | `solo_propiedades`, retroceder `last_published_at` y llamar al cron de la vista previa. |
| B6 | Resuelto | §2: `failed` + `republicacion_fallida` + Reintentar desde el paso guardado. |
| B7 | Resuelto | §3 `elegirSiguiente`: cuenta propiedades distintas y cada aviso va por su fecha. |
| B8 | Resuelto | El escenario "Interruptor apagado" quedó reescrito. |
| B9 | Resuelto | Sonda 1.2 ampliada y `fotos_esperadas`. |
| B10 | **A medias** | La republicación va primero, pero exige "≥ 25 s restantes" mientras ficha-manda corta todo a los 18 s (N9). |
| B11 | Resuelto | §3 `elegible` con todas las exclusiones. |

**¿Algún hallazgo del auditor 1 era incorrecto?** No en el fondo. Lo único a precisar es A16, segundo punto:
`processPublishes` SÍ termina en `publicarConCodigoLibre` (`argenprop/adapter.ts:173`). Lo falso del design v1 era
que usara el `metadata.codigo` guardado: usa `apCodigo(property)` porque `buildPublishOpts` devuelve `{}` para
Argenprop (`worker.ts:30`, `adapter.ts:166`). El resto de las citas del auditor 1 coinciden con el código.

---

## 2. Hallazgos nuevos

### N1 (alta): si `needs_update` sigue en `true` durante el envío, el worker manda lo mismo una y otra vez (o pierde cambios)
- **Qué está mal:** la v2 deja `needs_update:true` "hasta el éxito" y abandona `update_in_progress` (design §3,
  "Exclusión mutua"). Pero hoy la única forma de saber si la ficha cambió DURANTE el envío es justamente esa:
  `metadataFinalTrasEnvio` (`worker-logic.ts:137-149`) considera "re-marcado" cualquier lectura fresca con
  `needs_update === true`. Si la marca nunca se baja, cada éxito parece un re-marcado y el aviso se reenvía en cada
  tick, para siempre: escrituras PUT cada minuto en ML y AP, y en AP el PUT reemplaza el aviso entero. Si para
  evitarlo se borra la marca al terminar, un cambio que el trigger anotó mientras el envío estaba en el aire se
  pierde sin que nadie lo note.
- **Corrección:** que el trigger escriba un contador o una marca de tiempo (`cambios_ficha_version`, por ejemplo
  `now()` o `version + 1`). El worker anota qué versión tomó, y al terminar fusiona sobre la lectura fresca: si la
  versión no cambió, limpia; si cambió, deja `needs_update`. También la unión de `cambios_ficha` tiene que tomar la
  de la lectura fresca. Agregar un test puro con las tres situaciones: sin cambio, cambio durante el envío y fallo
  durante el envío.

### N2 (alta): `processPublishes` sigue sin vencimiento y sin idempotencia, y ficha-manda lo usa para volver a publicar
- **Qué está mal:** la reserva de `processPublishes` es `status='publishing'` (`worker.ts:422-429`), y nada en el
  código vuelve a levantar un listing que quedó en `publishing` (grep: solo `portal-health` lo cuenta). Con
  ficha-manda, "vendida → disponible" pasa por este camino (design §3), y la publicación de ML son hasta 5 llamadas
  (`mercadolibre/adapter.ts:61-146`: validar la categoría, tipos de publicación, POST, POST de la descripción y
  reintento por tier). Si Netlify corta después del POST y antes del UPDATE: (a) queda un aviso ACTIVO en ML que la
  plataforma no conoce (no se cierra al reservar ni recibe cambios de la ficha), y (b) el listing queda en
  `publishing` para siempre, la propiedad figura sin aviso y no aparece ningún error. Es el mismo caso que B2, pero
  la v2 solo lo resolvió para la republicación mensual. El design dice "publicar toma `reclamar_sync_listing`", pero
  eso no cambia el filtro `status='pending'`.
- **Corrección:** `processPublishes` toma `reclamar_sync_listing` y deja de usar `publishing` como lock, o un
  listing en `publishing` con más de N minutos vuelve a `pending`. Antes de volver a publicar uno que ya había
  arrancado, busca en ML por la misma marca que defina la sonda 1.1 de la republicación (`seller_custom_field` o lo
  que aplique). Si no se encuentra una marca buscable, el fallback es buscar entre los activos de la cuenta, con
  título y dirección de la propiedad, publicados después de que arrancó el intento. Escenario: "se corta después de
  publicar en ML → el próximo tick no publica un segundo aviso". Moverlo a la parte de ficha-manda, que es la que
  sale primero.

### N3 (alta): "Idempotencia… y se completan las marcas" contradice el escenario "Pausa manual"
- **Qué está mal:** design §2, `estado-portal`: "si el vivo ya está como debe, `nada` (y se completan las marcas)".
  Caso: el asesor pausó a mano el aviso de ML y la propiedad pasa a Reservada. El vivo ya está pausado → `nada` y se
  completa `pausado_por_estado`. Cuando vuelve a Disponible, ese aviso se reactiva. El spec dice exactamente lo
  contrario ("el de MercadoLibre sigue pausado"). Con la regla tal como está escrita, el escenario falla.
- **Corrección:** completar la marca `*_por_estado` solo si la acción la ejecutó la plataforma. Si el vivo ya
  estaba pausado sin la marca, guardar `pausa_manual_previa:true` (o no guardar nada) y no reactivarlo después.
  Escribir esa regla en `estado-portal.ts` con un test de la secuencia completa.

### N4 (media): las marcas `ap_estado`, `pausado_por_estado` y `cerrado_por_estado` quedan viejas después de una acción manual
- **Qué está mal:** las rutas manuales cambian el estado sin tocar esas claves: `ml-publish` PATCH escribe solo
  `status`/`last_error` (`ml-publish/route.ts:277-284`), `ap-publish` PATCH baja/republish
  (`ap-publish/route.ts`, PATCH, `update({ status: newStatus })`) y `republicarAp` suspende
  (`sincronizar-portal.ts:548`). Consecuencias:
  1. Si el asesor reactiva a mano un aviso de AP reservado, `ap_estado` sigue en `reservado`, y el próximo cambio
     de ficha vuelve a reservarlo (tasks 3.2: "reaplica `ap_estado`").
  2. Un listing `published` que conserva `pausado_por_estado` queda excluido para siempre de la republicación
     (`elegible` excluye esa marca).
  3. El cambio de tipo en AP con la propiedad reservada la deja "suspendida" (el A11.2 sigue vigente).
- **Corrección:** toda escritura de estado (rutas manuales, plan B, `republicarAp`, `processEstados`) fusiona
  `ap_estado` con el estado real que dejó, y borra `pausado_por_estado`/`cerrado_por_estado` cuando la acción es
  manual. `republicarAp` reaplica `ap_estado` en lugar de `suspender`. Agregar las tareas que faltan: hoy ninguna
  menciona `ap-publish` PATCH ni `sincronizar-portal`.

### N5 (media): al salir de descartada, `status='draft'` esconde Difusión, Informes y la landing
- **Qué está mal:** la v2 resolvió A2 sacando la condición `approved` del trigger, pero `buildStatusPatch` sigue
  dejando `status='draft'` (`commercial-status.ts:166`). Con eso, `visibleTabs` muestra Difusión, Visitas e
  Informes solo con `status==='approved'` (`lib/properties/detail-view.ts:93-97`), y la landing pública filtra
  `status='approved'` (`app/p/[slug]/page.tsx:29,48`). En el escenario "Salir de descartada", los portales se
  republican, pero el equipo no ve las tarjetas, ni "Actualizando el estado…", ni `estado_fallido` con su
  Reintentar, ni la fecha de renovación; la landing sigue caída y el informe quincenal no aparece.
- **Corrección:** que `buildStatusPatch`, al salir de `descartada`, restaure `approved` si la propiedad cumple
  `evaluarCaptacion` (`lib/properties/captacion.ts:53`), o guardar `status_previo` al descartar. Agregar al
  escenario "Salir de descartada": "la pestaña Difusión vuelve a verse y la landing responde".

### N6 (media): en modo agregar, el aviso nuevo le manda las consultas al captador y no a quien muestra la propiedad
- **Qué está mal:** `syncPortalPropertyMap` escribe `assigned_to: property.assigned_to`, o sea el captador
  (`mapa-avisos.ts:45`). Las consultas se rutean al `assigned_to` de la fila del mapa (`match.ts:117`,
  `cron/portal-inquiries/route.ts:284`), y desde el PR #68 esa fila guarda QUIÉN MUESTRA la propiedad, que es otra
  comisión (`identificar.ts:1-11`, `quienMuestraLaPropiedad` en `:157`). Con una republicación por mes, cada aviso
  nuevo vuelve a mandarle el WhatsApp al captador y rompe la asignación que se eligió a mano. El proposal promete
  "siguen llegando al asesor de la propiedad", y eso no se cumple.
- **Corrección:** en modo agregar, la fila nueva hereda `assigned_to` de la fila del id anterior del mismo listing
  (si existe). Solo si no hay fila anterior se usa `property.assigned_to`. Escenario: "consulta al aviso republicado
  de una propiedad que muestra otro asesor → le llega a ese asesor".

### N7 (media): el informe deja de leer el mapa y pierde avisos que no son de `property_listings`
- **Qué está mal:** la republicación (§6) cambia el informe a "deja de leer el mapa … usa
  `idsDeMercadoLibreEnPeriodo`". Pero el mapa también guarda los avisos de ML **subidos a mano y conectados** a la
  propiedad (`identificarAviso` escribe `property_id`, `identificar.ts:63-97`), y esos no viven en
  `property_listings`. Tampoco escriben `ids_anteriores` los otros caminos que cambian `external_id`: el plan B de
  ML (`finalizarReemplazo`, `sincronizar-portal.ts:399-428`, solo guarda `reemplaza_a`) y un `ml-publish` POST sobre
  un listing cerrado. El informe perdería esas visitas.
- **Corrección:** que `ids_anteriores` lo escriba TODO camino que cambia `external_id` (plan B, `ml-publish`,
  `processPublishes`, republicación). El informe toma `idsDeMercadoLibreEnPeriodo` del listing MÁS las filas del mapa
  de la propiedad que no son de la plataforma (`notes` distinto de `property:<id>`), ordenadas por `updated_at desc`.

### N8 (media): asistentes de publicación: el autoguardado se publica en el otro portal, y lo que se carga en el asistente se pierde
- **Qué está mal:**
  1. `ml-preview` y `ap-preview` PATCH escriben `title`, `description` y el orden de `photos` en `properties` en
     cada "Siguiente" (`ml-preview/route.ts:173-174`, `ap-preview/route.ts:108-109`). Con el trigger nuevo, los
     borradores intermedios del asistente de ML (por ejemplo, una descripción generada todavía sin revisar) se
     publican en el aviso VIVO de Argenprop en menos de 2 minutos, y viceversa.
  2. El design afirma "Los asistentes escriben esos datos en la ficha" (§2, "Precedencia"). Es falso para las
     características y los aptos: el asistente de ML los guarda solo en `metadata.ml_attributes`
     (`ml-preview/route.ts`, `draftPatch.ml_attributes`) y el de AP en sus overrides. Con "la ficha gana", lo que el
     asesor corrige en el paso Campos se descarta sin avisarle.
- **Corrección:**
  1. Decidirlo y escribirlo en el spec. Recomiendo que el asistente escriba título y descripción en la ficha solo al
     publicar, o que el paso muestre "esto se cambia en los dos portales".
  2. Que el paso Campos de los asistentes escriba en la ficha (con la lista blanca de `editable-fields`) los campos
     que maneja la ficha, o que los muestre de solo lectura con el enlace a Modificar ficha. Falta una tarea para
     esto, y un escenario: "cambio los ambientes en el asistente de ML → la ficha y el aviso de AP quedan iguales".

### N9 (media): presupuesto de tiempo: dos números contradictorios y un techo que nadie midió
- **Qué está mal:** ficha-manda dice "no arranca trabajo nuevo pasados 18 s" y que el orden es "estados → updates
  → publicaciones → resto". La republicación dice que va "PRIMERO" y que empieza solo con "≥ 25 s restantes". Si el
  corte es a los 18 s, nunca quedan 25 s; si el techo real de Netlify fuera 26 s, 25 s solo existen en el primer
  segundo del tick. `maxDuration = 60` (`app/api/cron/publish-listings/route.ts:4`) no aplica en Netlify (CLAUDE.md,
  "REGLA DURA"), y ningún documento dice cuánto dura de verdad una función acá.
- **Corrección:** medir el techo real (loguear la duración de cada tick del cron y forzar uno largo en la vista
  previa). Definir UNA constante `TECHO_TICK_MS` y los márgenes derivados en `worker.ts`, y escribir el orden
  completo en un solo lugar. Ejemplo: republicación solo si `transcurrido < X` y sus dos pasos caben en `TECHO - X`.
  Corregir el design de los dos changes para que citen la misma regla.

### N10 (media): el `FLOORS` equivocado no se borra nunca
- **Qué está mal:** `armarActualizacionMl` reenvía TODOS los atributos escribibles del vivo (`edicion.ts:53-75`),
  así que el `FLOORS = <piso>` que hoy tienen los departamentos y PH publicados (`mapping.ts:183`) se reenvía en cada
  actualización. La puesta al día solo agrega `UNIT_FLOOR`. El escenario "no recibe `FLOORS`" se cumple en el alta,
  pero ML sigue mostrando "N pisos" en los avisos existentes. En casas, tampoco está decidido qué pasa con el
  `FLOORS` que ya se mandó (hoy es el piso, no la cantidad de plantas).
- **Corrección:** que `datos-de-ficha` emita `FLOORS: null` (vaciar con `ML_VALOR_VACIO`, `edicion.ts:26`) en
  departamentos y PH cuando el `FLOORS` vivo coincide con `floor`. Para casas, decidir con el dueño. Agregar al
  escenario "Avisos ya publicados con el dato mal": "y ya no muestran `FLOORS`".

### N11 (media): la puesta al día y el primer cambio pisan todas las características sin que el dueño vea qué cambia
- **Qué está mal:** `caracteristicas` es un grupo de 8 campos. El primer cambio de CUALQUIER característica, y la
  puesta al día (`cambios_ficha=['caracteristicas']` en todos los publicados, design §3), mandan los 8 valores de la
  ficha a los dos portales. El caso Doblas muestra que la ficha y los portales difieren seguido (17 / 10 / 40), y
  la ficha no siempre es la que tiene razón. La simulación solo lista acciones de ESTADO; nadie ve el diff de
  características antes del `--commit`.
- **Corrección:** que la simulación de `estados-a-portales.ts` (o una propia) liste por aviso y por campo el valor
  vivo y el de la ficha, reusando `diferencias-con-ficha`, y que el dueño apruebe con eso a la vista. Avisarlo en el
  proposal: después del deploy, la primera edición de una característica alinea las otras siete.

### N12 (media): AP: el estado del listing para vendido/suspendido no está definido, y "Vendida" en alquiler sale como "Vendido"
- **Qué está mal:** el design solo dice `paused`/`closed`/`published` en general. Para AP no queda claro qué
  `property_listings.status` toma un aviso "Vendido" o "Suspendido". Eso decide si `processUpdates` (que incluye
  `paused`) le hace un PUT a un aviso vendido, si `sincronizar` lo trata como sincronizable (`ESTADOS_SINCRONIZABLES`
  = published y paused, `sincronizar-portal.ts:148`) y lo vuelve a suspender, y qué hace la puesta al día. Además,
  Argenprop tiene `alquilado` (`argenprop/adapter.ts:35`): una propiedad en alquiler marcada "Vendida" saldría como
  "Vendido".
- **Corrección:** una tabla `(portal, estado comercial, operación) → (acción en el portal, status del listing,
  marcas)` en el design, con su test en `estado-portal`. Alquiler + vendida → AP `alquilado`.

### N13 (media): AP cerrado por estado a mitad de la republicación: volver a Disponible no está cubierto
- **Qué está mal:** si la propiedad se reserva después de `cerrar_viejo` en AP, el aviso queda ELIMINADO y el
  listing `closed`+`cerrado_por_estado` (republicación §4). Las reglas de `estado-portal` solo dicen "cerrado → se
  publica de nuevo" para ML; para AP, "Vuelve a Disponible" es `setEstado(publicado)`, que sobre un aviso eliminado
  no sirve. El escenario "al volver a Disponible, se publica de nuevo" no se cumple en Argenprop.
- **Corrección:** AP `closed`+`cerrado_por_estado` → `republicar` por `processPublishes`, con el código guardado
  (el siguiente si sigue ocupado). Agregar el test.

### N14 (media): la fase 1 de QA no queda aislada de los avisos reales
- **Qué está mal:** llamar a `/api/cron/publish-listings` de la vista previa corre el worker NUEVO completo sobre
  TODOS los listings de la base de producción: `processPublishes` con relectura (cierra por estado cualquier
  `pending` real de una propiedad no disponible) y `processUpdates` con `paused`, entre otros. Eso contradice "QA
  solo con `[TEST`" (preflight #13). Además, para el escenario "volver a disponible desde vendida", el worker VIEJO
  de producción levanta el `pending` de la `[TEST` (`worker.ts:391-398`) y lo publica con el código viejo: el
  truco de "escribir a los ~10 s del minuto" no protege ese caso.
- **Corrección:** un filtro opcional en el worker (`WORKER_SOLO_PROPIEDADES`, env var de la vista previa o
  parámetro firmado) que limite TODAS las colas a la `[TEST`. Para el caso `pending`, dejar `next_attempt_at` en el
  futuro y que el worker filtrado lo ignore para esa propiedad. Lo mismo para la QA de la republicación.

### N15 (baja): el preflight de ficha-manda quedó en v1
- "El primer encendido manda a Doblas 248 a Reservado": falso en v2 (lo hace la puesta al día con OK).
  "ML `not_yet_active` → se delega en los flags existentes": falso en v2 (`esperar`). El preflight es lo que lee el
  dueño para aprobar; hay que actualizarlo.

### N16 (baja): `estado_objetivo` en listings `failed` y `pending` sin regla, y Reintentar puede duplicar
- **Qué está mal:** el trigger escribe el objetivo en `failed` y `pending` (design §1), pero `decidirAccionEstado`
  no define qué hacer con ellos. Si para `failed` decidiera `republicar`, revive publicaciones abandonadas. Y un
  "Reintentar" de `republicacion_fallida` después de que algo ya volvió a publicar ese listing crearía un segundo
  aviso.
- **Corrección:** `failed` → `nada` (solo limpia el objetivo). La ruta de Reintentar de republicación verifica que
  el listing siga `failed` con el mismo `external_id` viejo antes de reencolar.

### N17 (baja): 0 y NULL no llegan al portal y la ficha deja de ser la fuente de verdad
- **Qué está mal:** `derivedAttributes` usa chequeos por verdad (`if (property.garages)`, `mapping.ts:168-171`):
  pasar de 1 cochera a 0 nunca llega al portal. Y "NULL → no se manda" deja el valor viejo. Las dos cosas
  contradicen "la ficha es la única fuente de verdad" sin que nadie se entere.
- **Corrección:** regla explícita en `datos-de-ficha` por campo. 0 se manda como "0" en cocheras, baños y
  dormitorios. Para NULL, decidir entre vaciar (`ML_VALOR_VACIO`; en AP, `null` en `valores`) o no tocar, y
  escribirlo en el spec.

### N18 (baja): la lista blanca de atributos ocultos tiene que cruzarse con la categoría
- Si `SUITABLE_FOR_MORTGAGE_LOAN`/`PROFESSIONAL_USE_ALLOWED` se suman a `allowedAttributeIds` sin mirar si la
  categoría los tiene (alquiler, PH, otras), ML rechaza el alta o el PUT completo. Corrección: lista blanca ∩ los
  atributos crudos de la categoría (`getRawAttributes`, que incluye los `hidden`), con un test de alquiler.

### N19 (baja): la republicación puede resucitar un aviso que ML cerró o pausó por fuera
- `elegible` mira el `status` de la base. Si el vivo está `closed`/`paused`/`under_review` en ML (moderación,
  vencimiento, pausa hecha en ML), `copiar` lo copia y `cerrar_viejo` "si ya está cerrado, seguir" publica uno
  nuevo y activo. Corrección: `copiar` exige vivo `active` (ML) o vigente (AP); si no, aborta sin tocar nada y lo
  anota.

### N20 (baja): consumidores que faltan en la reserva larga de la republicación
- §2 no incluye `DELETE /ml-publish` (alias de pausa, `ml-publish/route.ts:306-371`, que además escribe la metadata
  entera), `POST /ml-publish`/`/ap-publish` ni `POST /portal-actualizacion` con `tipo:'ficha'`/`'estado'`. Los tres
  tienen que responder 409 "Se está renovando el aviso".

---

## 3. Orden de despliegue (sin cambios de fondo)

El orden columnas → código → trigger → puesta al día es correcto. Agregar dos condiciones antes de aplicar el
trigger: N1 resuelto (si no, el primer cambio de ficha genera envíos sin fin) y N2 resuelto (el trigger habilita
"volver a disponible desde vendida", que pasa por `processPublishes`).
