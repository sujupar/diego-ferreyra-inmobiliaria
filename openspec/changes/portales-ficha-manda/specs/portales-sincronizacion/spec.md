## ADDED Requirements

### Requirement: La ficha manda sobre los avisos
Cuando cambia en la ficha el título, la descripción, las fotos, las expensas, una característica (ambientes,
dormitorios, baños, cocheras, superficie cubierta, superficie total, antigüedad, piso), el apto crédito o el apto
profesional, el sistema SHALL mandar ese cambio, y solo ese, a cada aviso de MercadoLibre y Argenprop de la
propiedad que esté publicado o pausado, sin que nadie lo confirme. El envío parte del aviso VIVO (lo demás del aviso
no se toca) y ocurre dentro de los 2 minutos.

#### Scenario: Cambiar el título
- **WHEN** un asesor cambia el título en "Modificar ficha" de una propiedad publicada en los dos portales
- **THEN** en menos de 2 minutos el título de los dos avisos es el de la ficha, y `property_publish_events` tiene un
  evento `updated` por portal con `payload.origen='ficha'` y `payload.cambiados` que incluye `titulo`

#### Scenario: Borrar una foto
- **WHEN** se borra una foto desde Multimedia
- **THEN** los dos avisos dejan de tener esa foto y conservan el orden del resto

#### Scenario: Cambiar la antigüedad
- **WHEN** se cambia la antigüedad de 17 a 20 en la ficha
- **THEN** MercadoLibre muestra "20 años" en `PROPERTY_AGE` y Argenprop 20 en `ANTIGUEDAD`

#### Scenario: Un dato que el portal no tiene
- **WHEN** se cambia "apto profesional" en una casa y Argenprop no admite ese dato para casas
- **THEN** Argenprop no recibe el dato, el envío NO falla y MercadoLibre sí lo recibe

#### Scenario: Aviso cerrado
- **WHEN** la propiedad tiene un aviso de MercadoLibre cerrado
- **THEN** ese aviso no recibe nada

#### Scenario: Un dato que no se manda solo
- **WHEN** se cambia el precio, la moneda, el tipo o la operación
- **THEN** no se manda nada solo y aparece el cuadro "¿Actualizamos los avisos?" como hasta hoy

### Requirement: Fallos visibles
Un envío automático que falla SHALL reintentarse y, al tercer fallo, quedar visible en la ficha con el motivo y un
botón "Reintentar".

#### Scenario: Portal caído
- **WHEN** Argenprop responde error tres veces seguidas al mandar un título
- **THEN** la tarjeta de Argenprop en Difusión dice que no se pudo actualizar, con el motivo legible y "Reintentar";
  MercadoLibre se actualizó igual

### Requirement: Título editable en la ficha
"Modificar ficha" SHALL permitir editar el título, de 1 a 60 caracteres.

#### Scenario: Título largo
- **WHEN** se escriben 61 caracteres
- **THEN** no se puede guardar y dice "El título puede tener hasta 60 caracteres (límite de MercadoLibre)"

#### Scenario: Celular
- **WHEN** se abre "Modificar ficha" a 390 px
- **THEN** el campo de título ocupa el ancho completo y se lee el contador de caracteres

### Requirement: Apto crédito y apto profesional son datos de la ficha
La ficha SHALL guardar apto crédito y apto profesional como Sí / No / Sin definir, editables en "Modificar ficha" y
en la visita, y mandarlos a los dos portales. A MercadoLibre se manda aunque la categoría lo marque oculto (casas).
"Sin definir" no manda nada. Apto crédito solo aplica a venta.

#### Scenario: Casa apta crédito
- **WHEN** se marca "Apto crédito: Sí" en una casa publicada en los dos portales
- **THEN** el aviso de MercadoLibre tiene `SUITABLE_FOR_MORTGAGE_LOAN = Sí` y el de Argenprop `AptoCredito = true`

#### Scenario: Publicar por primera vez
- **WHEN** se publica en MercadoLibre una propiedad con "Apto crédito: Sí"
- **THEN** el aviso sale con ese dato sin que el asistente lo pregunte

#### Scenario: Los portales no coinciden hoy
- **WHEN** se carga el dato inicial de las propiedades ya publicadas
- **THEN** donde los dos portales dicen lo mismo se copia a la ficha; donde no coinciden queda "Sin definir" y la
  ficha muestra la franja "Revisar" con los dos valores para que alguien elija

#### Scenario: Abogado
- **WHEN** un abogado pide cambiar el apto crédito por la red
- **THEN** recibe 403 y no cambia nada

### Requirement: El estado comercial llega a los portales
Al cambiar el estado comercial de una propiedad, por cualquier camino (ficha, descarte en lote u otro), el sistema
SHALL llevar sus avisos publicados o pausados al estado que corresponde, dentro de los 2 minutos, según la tabla del
proposal.

#### Scenario: Reservar
- **WHEN** se marca "Reservada" una propiedad publicada en los dos portales
- **THEN** en menos de 2 minutos el aviso de MercadoLibre está pausado, el de Argenprop en "Reservado", los dos
  listings en `paused` y hay un evento por portal con `payload.origen='estado'`

#### Scenario: Volver a disponible desde reservada
- **WHEN** esa propiedad vuelve a "Disponible"
- **THEN** los dos avisos vuelven a estar activos con el mismo id y el mismo enlace

#### Scenario: Volver a disponible desde vendida
- **WHEN** una propiedad vendida (aviso de ML cerrado) vuelve a "Disponible"
- **THEN** MercadoLibre tiene un aviso nuevo con los datos de la ficha, el listing guarda el id y el enlace nuevos,
  las consultas del aviso nuevo llegan al asesor de la propiedad, y Argenprop vuelve a "Publicado"

#### Scenario: Recién publicado
- **WHEN** se reserva una propiedad cuyo aviso de ML todavía está "procesando" (not_yet_active)
- **THEN** el aviso se pausa apenas ML lo activa (como el botón Pausar de hoy) y no se pierde la orden

#### Scenario: Cambios seguidos
- **WHEN** se marca Reservada y enseguida Disponible, antes de que el envío corra
- **THEN** los avisos terminan activos (manda el último estado), no pausados

#### Scenario: Descarte en lote
- **WHEN** se descarta una propiedad desde el listado
- **THEN** sus avisos se cierran (ML) y se suspenden (Argenprop) igual que desde la ficha
