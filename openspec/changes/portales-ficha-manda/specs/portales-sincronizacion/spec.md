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

#### Scenario: Cambio durante el envío
- **WHEN** se cambia el título mientras se está mandando un cambio de fotos
- **THEN** los dos cambios llegan al portal, y después no se vuelve a mandar nada si la ficha no cambia más

#### Scenario: Cero y vacío
- **WHEN** las cocheras pasan de 1 a 0, y la superficie total se borra de la ficha
- **THEN** los avisos muestran 0 cocheras y conservan la superficie total que tenían

#### Scenario: Consulta al aviso nuevo
- **WHEN** la propiedad la muestra un asesor distinto del captador y su aviso de MercadoLibre se vuelve a publicar
- **THEN** las consultas del aviso nuevo le llegan al asesor que la muestra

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

#### Scenario: Pausa manual
- **WHEN** un asesor pausó a mano el aviso de MercadoLibre y la propiedad pasa por Reservada y vuelve a Disponible
- **THEN** el aviso de Argenprop vuelve a "Publicado" y el de MercadoLibre sigue pausado (la pausa manual se respeta)

#### Scenario: Se reserva mientras se vuelve a publicar
- **WHEN** una propiedad vendida vuelve a Disponible y, antes de que su aviso de MercadoLibre se publique, se marca Reservada
- **THEN** no se publica ningún aviso activo: el listing queda cerrado por estado

#### Scenario: Salir de descartada
- **WHEN** una propiedad descartada (captada) vuelve a Disponible y después se cambia su título
- **THEN** los avisos vuelven a publicarse, la pestaña Difusión y la landing vuelven a verse, y el título nuevo llega
  a los dos portales

#### Scenario: Alquiler marcado vendido
- **WHEN** una propiedad en alquiler se marca "Vendida"
- **THEN** MercadoLibre cierra el aviso y Argenprop lo marca "Alquilado"

#### Scenario: Corte después de publicar
- **WHEN** al volver a Disponible el worker publica el aviso de MercadoLibre y se corta antes de guardarlo
- **THEN** el tick siguiente encuentra ese aviso y lo adopta; nunca queda un segundo aviso activo

### Requirement: Puesta al día de los estados actuales
Antes de encender el envío automático, el sistema SHALL listar en una simulación cada aviso de propiedades que hoy no
están disponibles con la acción que tomaría, y aplicarla solo con el OK del dueño.

#### Scenario: Doblas 248
- **WHEN** se corre la simulación con Doblas 248 reservada y publicada en los dos portales
- **THEN** la lista dice "MercadoLibre: pausar · Argenprop: Reservado" y no se toca nada hasta el `--commit`

### Requirement: Piso de la unidad
El piso de la ficha SHALL mandarse a MercadoLibre como "Número de piso de la unidad" (`UNIT_FLOOR`) en departamentos
y PH, y nunca como "Cantidad de pisos" (`FLOORS`). Planta baja es 0; los subsuelos no se mandan; en casas no se manda.

#### Scenario: Departamento en el 4º piso
- **WHEN** se publica o se actualiza un departamento con piso 4
- **THEN** el aviso de MercadoLibre tiene `UNIT_FLOOR = 4` y no recibe `FLOORS`

#### Scenario: Avisos ya publicados con el dato mal
- **WHEN** se aplica la puesta al día
- **THEN** los departamentos y PH publicados pasan a tener `UNIT_FLOOR` con el piso de la ficha

### Requirement: Un envío cortado se retoma
Si el envío automático se corta a mitad de camino (límite de tiempo), el sistema SHALL retomarlo en un tick
siguiente; nunca queda trabado sin envío ni aviso de error.

#### Scenario: Corte de Netlify
- **WHEN** el worker se corta después de reservar el listing y antes de enviar
- **THEN** a los 3 minutos la reserva vence y el envío sale en el tick siguiente

### Requirement: Datos de la ficha en "Editar datos del aviso"
Los datos que maneja la ficha SHALL verse de solo lectura en "Editar datos del aviso" de cada portal, con el texto
"Se edita en Modificar ficha y se actualiza en los dos portales".

#### Scenario: Intentar editar el título desde MercadoLibre
- **WHEN** un asesor abre "Editar datos del aviso" de MercadoLibre
- **THEN** el título y la descripción aparecen sin poder editarse, con el enlace a Modificar ficha; un pedido por la
  red que intente cambiarlos responde 400

### Requirement: Asistentes de publicación
Los asistentes de MercadoLibre y Argenprop SHALL escribir título y descripción en la ficha recién al publicar,
avisando que cambian los dos portales, y mostrar de solo lectura las características y aptos que maneja la ficha.

#### Scenario: Borrador del asistente
- **WHEN** un asesor avanza por el asistente de MercadoLibre con una descripción nueva y no publica
- **THEN** la ficha y el aviso de Argenprop no cambian

#### Scenario: Ambientes en el asistente
- **WHEN** un asesor abre el paso Campos del asistente
- **THEN** ambientes, superficies, antigüedad, piso y aptos se ven sin poder editarse, con el enlace a Modificar ficha
