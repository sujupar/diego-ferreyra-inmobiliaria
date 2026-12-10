# Auditoría 3: diseños v3 (commit `188a899c`)

Auditor 2, segunda vuelta, 2026-12-10. Revisé los cambios de `b646a749..188a899c` (§7 del design de ficha-manda,
§8 del design de republicación, spec, proposal, preflight y tasks) contra el código del worktree. No accedí a la red
ni a la base. Uso la misma escala de severidad que las auditorías anteriores.

## 1. Estado de N1–N20 y de los 7 "a medias" de la auditoría 1

**N1–N20: 17 resueltos y 3 a medias. "A medias" de la auditoría 1: 5 resueltos y 2 a medias.**

| # | Veredicto | Evidencia en v3 |
|---|---|---|
| N1 | Resuelto | §1 (`ficha_version` en el trigger), §3 (`metadataFinalTrasEnvio` compara versiones), tarea 2.8, escenario "Cambio durante el envío". |
| N2 | **A medias** | §7 agrega la reserva con vencimiento, la marca y la adopción (tarea 3.11), pero la búsqueda de respaldo no ve un aviso recién creado (ver C2). |
| N3 | Resuelto | §2: las marcas `*_por_estado` se escriben solo si la plataforma ejecutó la acción. |
| N4 | Resuelto | §7 "Acciones manuales" y tarea 3.12. |
| N5 | **A medias** | §7 y tarea 2.10, pero `evaluarCaptacion` devuelve "no captada" para cualquier propiedad descartada, así que la regla nunca restaura `approved` (ver C3). |
| N6 | Resuelto | §7 "Mapa de consultas", tarea 3.13 y escenario "Consulta al aviso nuevo". |
| N7 | **A medias** | §8.6 de la republicación: el filtro "`notes` distinto de `property:<id>`" excluye justo las filas que quiere conservar (ver C4). |
| N8 | Resuelto | §7 "Asistentes", tareas 3.14 y 4.6, Requirement "Asistentes de publicación". |
| N9 | Resuelto | §3, `TECHO_TICK_MS` medido (tarea 0.4) y orden único del tick. Quedó un resto viejo en la tarea 3.1 (ver C5). |
| N10 | Resuelto | §7 "Piso viejo", tareas 2.11 y 6.5. |
| N11 | Resuelto | §7, tarea 6.5 y proposal. |
| N12 | Resuelto | Tabla de §7 (incluye alquiler → `alquilado`) y escenario. Introduce C1. |
| N13 | Resuelto | Tabla de §7 y §8 de la republicación. |
| N14 | Resuelto | `WORKER_SOLO_PROPIEDADES` (tareas 3.15 y 5.1). La salvaguarda de producción es frágil (ver C6). |
| N15 | Resuelto | El preflight está reescrito en v3. |
| N16 | Resuelto | Tabla de §7 (`failed`/`draft` → nada) y §8 de la republicación (Reintentar verifica el `external_id`). |
| N17 | Resuelto | §7 y escenario "Cero y vacío". |
| N18 | Resuelto | §7: lista blanca ∩ `getRawAttributes`. |
| N19 | Resuelto | Republicación §4, paso `copiar`. |
| N20 | Resuelto | Republicación §8. |
| A2 | **A medias** | Depende de N5 (C3). |
| A6 | Resuelto | Vía N1 y N9. |
| A11 | Resuelto | Vía N4 (`republicarAp` reaplica `ap_estado`). |
| A13 | Resuelto | Vía N10. |
| A14 | Resuelto | Vía N14 (ver C6). |
| B2 | **A medias** | Republicación §8 agrega la búsqueda de respaldo, pero solo entre avisos activos (C2). |
| B10 | Resuelto | Vía N9: el orden único y la regla del "peor caso". |

## 2. Hallazgos nuevos y contradicciones

### C1 (alta): los avisos de AP en vendido, alquilado o suspendido traban la cola de actualizaciones, o pierden los cambios de la ficha
- **Qué está mal:** la tabla de §7 deja esos avisos de AP con el listing en `paused`. El trigger marca
  `needs_update` en listings `published` **o `paused`** (§1), y §7 dice que `processUpdates` "no hace PUT" a esos
  avisos, pero no dice qué pasa con la marca:
  - Si se saltea sin limpiarla, la consulta `contains({needs_update:true}).limit(5)` (`worker.ts:296-301`, ahora
    también con `paused`) vuelve a traer las mismas filas en cada tick. Con 5 avisos vendidos o suspendidos que
    tuvieron un cambio de ficha, la cola se llena y ningún otro aviso se actualiza más.
  - Si se limpia, el cambio se pierde: al volver a Disponible, AP pasa a "publicado" con `setEstado` y muestra los
    datos viejos.
- **Corrección:**
  - Filtrar en la consulta por `metadata->>ap_estado` (excluir `vendido`/`alquilado`/`suspendido`), o ordenar por
    antigüedad de la marca y saltear sin contar contra el lote.
  - Conservar `needs_update` y `cambios_ficha` mientras el aviso esté en esos estados.
  - Cuando `processEstados` lo vuelve a "publicado", los cambios pendientes salen en el `processUpdates` del mismo
    tick.
  - Escenario: "se cambia el título de una propiedad vendida y después vuelve a Disponible → AP muestra el título
    nuevo".
  - Test: 6 avisos vendidos con marca más 1 publicado con marca → el publicado se envía.

### C2 (alta): la búsqueda que evita duplicados no ve el aviso recién creado
- **Qué está mal:** el respaldo de §7 (ficha-manda) y de §8 (republicación) busca "entre los activos de la cuenta
  con el mismo título creados después de `desde`". Pero un aviso nuevo de ML queda 1–2 minutos en
  `not_yet_active` (CLAUDE.md, "ML procesa las fotos de forma ASÍNCRONA"; `worker.ts:103`), y el tick siguiente
  corre a los 60 s. El aviso huérfano no está "activo" todavía: no aparece, se publica otro y queda un duplicado,
  que es justo lo que el escenario "Corte después de publicar" promete que no pasa. El informe ya busca con
  `status=active` (`informes/fuentes/index.ts:84`), y es fácil copiar ese patrón. La búsqueda por la marca
  `seller_custom_field` tiene el mismo riesgo si filtra por estado.
- **Corrección:** buscar sin filtro de estado, o con `active`, `not_yet_active`, `paused` y `under_review`
  explícitos. Si la sonda 0.5 / 1.1 muestra que `not_yet_active` no sale en el buscador, no volver a publicar
  mientras `now - desde` sea menor a 5 minutos (esperar en vez de crear). Agregar el caso al QA: cortar después del
  POST y llamar al worker antes de que ML active el aviso.

### C3 (media): "salir de descartada → `approved` si cumple `evaluarCaptacion`" nunca da verdadero
- **Qué está mal:** `evaluarCaptacion` devuelve `{captada:false, motivo:'descartada'}` cuando `status==='descartada'`
  (`lib/properties/captacion.ts:53`). En el momento del cambio, la propiedad que sale de descartada tiene justamente
  `status='descartada'`, así que la regla deja siempre `draft`. El escenario "Salir de descartada … la pestaña
  Difusión y la landing vuelven a verse" falla. Además, `buildStatusPatch` es puro y su entrada (`StatusChangeInput`)
  no trae fotos ni estado legal.
- **Corrección:** que la ruta lea `photos` y `legal_status` y evalúe con el status anterior al descarte (guardar
  `status_previo` al descartar es lo más simple: el descarte en lote pasa por `PUT /api/properties/[id]`), o con
  `evaluarCaptacion({...i, status: 'draft'})`. Agregar un test: "descartada con fotos y legal aprobado →
  `approved`".

### C4 (media): el filtro "`notes` distinto de `property:<id>`" pierde las filas que tenía que conservar
- **Qué está mal:** los avisos conectados a mano se insertan sin `notes` (`identificarAviso`,
  `lib/consultas/identificar.ts:63-97`, sin esa clave), o sea con `notes = NULL`. En SQL/PostgREST, `notes <> 'x'`
  da NULL para esas filas y las EXCLUYE (`.neq` se traduce a `<>`). Las auto-registradas por el cron llevan otro
  texto (`cron/portal-inquiries/route.ts:257`) y sí pasarían. El informe seguiría sin los avisos subidos a mano,
  que es justo lo que N7 quería recuperar.
- **Corrección:** escribir el filtro como `or(notes.is.null,notes.neq.property:<id>)`, o mejor por la ausencia en
  `property_listings`: "external_code que no es el `external_id` actual ni está en `ids_anteriores`". Test con una
  fila de `notes` NULL.

### C5 (baja): en el design de ficha-manda siguen vigentes textos que §7 reemplazó
- Título "(v2)". §3 "si la sonda 0.2 muestra que el PUT lo cambia" (es la 0.1; §7 ya dice 0.1). §6.1 sigue
  describiendo el truco de "escribir las marcas a los ~10 s", que §7 reemplaza por `WORKER_SOLO_PROPIEDADES`. La
  tarea 3.1 sigue diciendo "Presupuesto de tiempo (18 s)", que contradice `TECHO_TICK_MS` medido. Quien implemente
  leyendo de arriba hacia abajo toma lo viejo. **Corrección:** integrar §7 en §2–§6 o tachar lo reemplazado, y
  corregir la tarea 3.1.

### C6 (baja): la salvaguarda "se ignora si `CONTEXT=production`" puede no existir en tiempo de ejecución
- En Netlify, `CONTEXT` es una variable del BUILD y no está garantizada dentro de la función en ejecución. Y si en
  la vista previa la variable `WORKER_SOLO_PROPIEDADES` falta o queda vacía, el worker de la vista previa vuelve a
  procesar todos los avisos reales (el caso de N14). **Corrección:** que el worker de la vista previa exija la
  variable (vacía o ausente = no procesa nada fuera de producción, detectado con `URL`/`DEPLOY_URL` o con una
  variable propia `WORKER_ES_PRODUCCION=1` cargada solo en el contexto de producción). Configurar
  `WORKER_SOLO_PROPIEDADES` con alcance "Deploy previews" en Netlify.

### C7 (baja): listings que quedaron en `publishing` antes del deploy
- §7: "Un listing que quedó en `publishing` por el código viejo vuelve a `pending` en el deploy". Un `publishing`
  viejo puede venir justo de un corte después del POST: tiene un aviso huérfano en ML y no tiene marca buscable, así
  que pasarlo a `pending` lo duplica. **Corrección:** contarlos antes (SQL) y revisarlos a mano: buscar en la cuenta
  de ML por título o dirección antes de reencolar. Lo más probable es que sean cero, pero hay que comprobarlo.

## 3. Veredicto
Los 20 hallazgos de la auditoría 2 tienen una respuesta en el diseño, y 17 quedan resueltos. Antes de codear hay que
cerrar C1 y C2 (altas: una traba la cola de actualizaciones y la otra duplica avisos) y C3 y C4 (medias). Las otras
tres son de redacción y operación.

## Vuelta 2 (diseños v4, commit `5078ef93`)

### Estado

| # | Veredicto | Evidencia |
|---|---|---|
| C1 | Resuelto | §8: la consulta de `processUpdates` excluye `ap_estado` vendido/alquilado/suspendido y conserva `needs_update`/`cambios_ficha` hasta que el aviso vuelve a publicado. |
| C2 | Resuelto | §8 (ficha-manda) y §8 (republicación): búsqueda en todos los estados del ítem, ningún reintento antes de 5 min y freno si hay más de un candidato. |
| C3 | Resuelto | §8: columna `status_antes_de_descartar` + trigger `BEFORE UPDATE OF status` que solo modifica `NEW`; restauración en `buildStatusPatch`. Al implementar, el trigger tiene que escribir solo si `OLD.status IS DISTINCT FROM 'descartada'`: si no, descartar dos veces (el descarte en lote no mira el estado previo) guarda `'descartada'` y al salir se restaura `'descartada'`. |
| C4 | Resuelto | §8 y republicación §6: `notes IS NULL OR notes <> 'property:<id>'`. |
| C5 | Resuelto | Título v4, "§7 y §8 mandan", §6 reescrita y tarea 3.1 corregida. Queda "sonda 0.2" en §3 (línea 91), que §7 ya corrige: sin peso. |
| C6 | **A medias** | Ver D1. |
| N2 | Resuelto | Vía C2. |
| N5 | Resuelto | Vía C3. |
| N7 | Resuelto | Vía C4. |
| A2 | Resuelto | Vía C3. |
| B2 | Resuelto | Vía C2. |

### D1 (media): el chequeo de C6 que separa la vista previa de producción probablemente nunca detecta la vista previa
- **Qué está mal:** §8 decide si el worker corre "fuera de producción" comparando `NEXT_PUBLIC_APP_URL` con la URL de
  producción. Pero esa variable arma los enlaces que reciben los CLIENTES: enlaces cortos
  (`lib/links/short-link.ts:47,61`), tokens de acceso (`lib/leads/access-token.ts:24`), video de bienvenida y reels.
  Tiene que valer la URL de producción también en las vistas previas: si no, cualquier enlace generado en una vista
  previa apuntaría a ella. Además es `NEXT_PUBLIC_`, o sea que se fija en el build. Con un solo valor, la vista
  previa se cree producción, ignora `WORKER_SOLO_PROPIEDADES` y el worker nuevo procesa TODOS los avisos reales
  durante la QA. Es el caso N14, que vuelve a aparecer.
- **Corrección:** decidirlo por el host del pedido que llega a la ruta del cron (`new URL(req.url).host` distinto
  del dominio de producción), o con una variable propia `WORKER_ES_PRODUCCION=1` cargada SOLO en el contexto
  "Production" de Netlify. Fuera de producción, sin `WORKER_SOLO_PROPIEDADES`, el worker no procesa nada. Al
  empezar la fase 1, comprobarlo con una llamada a la vista previa sin la variable: tiene que responder sin
  procesar ningún listing.

### Veredicto
Queda un hallazgo de peso: D1 (media), que reabre N14 por la vía de C6. Corregido D1, no quedan hallazgos de peso.
