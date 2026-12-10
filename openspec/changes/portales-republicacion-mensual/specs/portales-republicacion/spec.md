## ADDED Requirements

### Requirement: Republicación a los 30 días
El sistema SHALL republicar cada aviso de MercadoLibre o Argenprop en estado publicado, de una propiedad Disponible,
cuya última publicación tenga 30 días o más, copiando el aviso vivo, entre las 3:00 y las 6:00 hora Argentina.

#### Scenario: Aviso de 30 días
- **WHEN** a las 3:00 un aviso de MercadoLibre cumple 30 días y el interruptor está encendido
- **THEN** esa madrugada hay un aviso nuevo con el mismo título, precio, atributos, fotos (misma cantidad y orden),
  descripción y video; el viejo está cerrado; `property_listings` tiene el id y enlace nuevos y
  `last_published_at` de hoy; y hay un evento `published` con `payload.origen='republicacion'` y el id anterior

#### Scenario: Argenprop
- **WHEN** un aviso de Argenprop cumple 30 días
- **THEN** queda un aviso nuevo con los mismos datos y características, el listing guarda el código y el IdAviso
  nuevos, y el anterior ya no se ve en Argenprop

#### Scenario: Fuera de horario
- **WHEN** un aviso cumple 30 días a las 14:00
- **THEN** no se toca hasta la madrugada siguiente

#### Scenario: Pausado o reservado
- **WHEN** el aviso está pausado o la propiedad está reservada, vendida o dada de baja
- **THEN** no se republica

#### Scenario: Interruptor apagado
- **WHEN** el interruptor está apagado
- **THEN** no se republica nada y el worker no llama a ningún portal por este motivo

### Requirement: Ritmo
El sistema SHALL republicar como mucho 5 propiedades por noche, una por vez, empezando por la publicación más vieja.

#### Scenario: Primer mes
- **WHEN** hay 12 propiedades con avisos vencidos
- **THEN** la primera noche se republican las 5 más viejas, la segunda las 5 siguientes y la tercera las 2 restantes

### Requirement: Nunca dejar la propiedad sin aviso
Si se cerró el aviso viejo y el nuevo no se pudo publicar, el sistema SHALL reintentarlo enseguida (sin esperar
otra noche) y, si falla 3 veces, mostrarlo en la ficha con el motivo y "Reintentar", y anotarlo en los eventos.
Si se corta a mitad de camino, el próximo tick retoma el paso pendiente sin duplicar el aviso.

#### Scenario: El portal rechaza el nuevo
- **WHEN** MercadoLibre rechaza el aviso nuevo después de cerrar el viejo
- **THEN** el worker lo reintenta en los minutos siguientes; al tercer fallo la tarjeta de MercadoLibre dice "No se
  pudo volver a publicar: <motivo>" con "Reintentar"

#### Scenario: Corte a mitad de camino
- **WHEN** el proceso se corta después de cerrar el viejo y antes de guardar el nuevo
- **THEN** el siguiente tick no cierra nada más y termina la publicación; nunca quedan dos avisos activos de la
  misma propiedad en el mismo portal

### Requirement: Consultas y métricas siguen el aviso
Las consultas del aviso viejo y del nuevo SHALL llegar al asesor de la propiedad, y el informe quincenal SHALL sumar
las visitas de MercadoLibre de los dos avisos dentro del período.

#### Scenario: Consulta al aviso viejo
- **WHEN** llega un mail de consulta de MercadoLibre con el id del aviso viejo después de republicar
- **THEN** la consulta queda ligada a la propiedad y avisa al asesor como antes

#### Scenario: Informe con republicación a mitad de quincena
- **WHEN** el aviso se republicó el día 8 y el informe es del 1 al 15
- **THEN** las visitas de MercadoLibre del informe son las del viejo del 1 al 8 más las del nuevo del 8 al 15

### Requirement: Fecha de renovación visible
La ficha SHALL mostrar en cada tarjeta de Difusión la fecha de publicación y la próxima renovación.

#### Scenario: Celular
- **WHEN** se abre la ficha a 390 px
- **THEN** se lee "Publicado el 12/11 · se renueva el 12/12" sin cortarse
