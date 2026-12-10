# portales-ficha-manda

## Por qué
El dueño pidió (2026-12-10) que lo que se cambia en la ficha de una propiedad llegue SOLO a MercadoLibre y
Argenprop: título, texto, fotos y el estado (reservada, vendida, dada de baja). Hoy:
- Fotos y expensas sí viajan solas (PR #34, trigger `requeue_listings_on_update` + worker `publish-listings`).
- Título y descripción NO: se cortaron a propósito el 2026-09-26 porque cada asistente de publicación escribía su
  título en la ficha y eso le cambiaba el título al otro portal. Con "la ficha manda" ese efecto pasa a ser lo
  buscado: un solo título y un solo texto, iguales en los dos portales.
- Ambientes, superficies, antigüedad, etc. tampoco viajan. Caso real: Doblas 248 tiene 17 años en la ficha, 10 en
  MercadoLibre y 40 en Argenprop.
- El estado comercial no le llega a ningún portal: Doblas 248 está reservada y sigue publicada como disponible.
- "Apto crédito" no se puede marcar en MercadoLibre para CASAS (ML lo marca `hidden` y el asistente lo esconde) y
  vive por separado en cada portal: en 6 de 16 propiedades MercadoLibre y Argenprop dicen cosas distintas.

## Qué cambia
- **La ficha es la única fuente de verdad** de título, descripción, fotos, expensas, características (ambientes,
  dormitorios, baños, cocheras, superficies cubierta y total, antigüedad, piso), apto crédito y apto profesional.
  Cualquier cambio de esos datos se manda solo, en menos de dos minutos, a los avisos publicados o pausados de
  MercadoLibre y Argenprop que maneja la plataforma.
- **Precio, moneda, tipo y operación NO cambian de comportamiento:** siguen preguntando "¿Actualizamos los
  avisos?" (decisión del dueño del 2026-11-11, reafirmada el 2026-12-10).
- **Título editable en "Modificar ficha"** (hasta 60 caracteres, el límite de MercadoLibre).
- **Apto crédito y apto profesional pasan a ser datos de la ficha** (Sí / No / Sin definir), editables en
  "Modificar ficha" y en la visita. Se mandan a MercadoLibre también en casas (verificado: `POST /items/validate`
  acepta los dos atributos en MLA401685 y el buscador público de ML ofrece el filtro "Es apto crédito" para casas).
- **Estado comercial → portales, automático** (decisión del dueño, "ok a las 5", 2026-12-10):
  | Estado en la ficha | MercadoLibre | Argenprop |
  |---|---|---|
  | Reservada | se pausa | estado "Reservado" |
  | Vendida | se cierra (libera el cupo) | estado "Vendido" |
  | Dada de baja / descartada | se cierra | se suspende |
  | Vuelve a Disponible | pausado → se reactiva; cerrado → se publica de nuevo solo | se vuelve a publicar ("Publicado") |
- **Primer envío de características:** como la ficha pasa a mandar, la primera edición de cualquier característica
  alinea las ocho en los dos portales; antes se muestra una simulación campo por campo para que el dueño la apruebe.
- **Asistentes de publicación:** título y texto pasan a la ficha recién al publicar; los datos de la ficha se ven de
  solo lectura en el asistente.
- **Corrección de un error actual:** el piso se mandaba a MercadoLibre como "Cantidad de pisos" del edificio; pasa
  a "Número de piso de la unidad" y se borra el dato mal cargado de los avisos publicados.
- Si un envío falla 3 veces, la ficha lo muestra con "Reintentar" (mecanismo existente `actualizacion_fallida`).

## Qué queda afuera
- Zonaprop (no hay conexión por API) y los 17 avisos de MercadoLibre subidos a mano por fuera de la plataforma
  (la plataforma no los conoce).
- Precio/tipo/operación automáticos (siguen con confirmación).
- Amenities y el resto del catálogo de Argenprop (Parte 2 pendiente).
- La republicación mensual: es el change `portales-republicacion-mensual`.

## Quién lo ve y lo usa
- Admin, dueño, coordinador y asesor con acceso a la propiedad: editan la ficha y ven el estado de los portales.
- Abogado: no ve Difusión ni edita estos datos (sin cambios).
- Nadie dispara el envío a mano: lo hace el worker `publish-listings` (pg_cron, cada minuto, ya existente).
