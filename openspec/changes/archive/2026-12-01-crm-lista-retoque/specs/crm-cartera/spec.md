## MODIFIED Requirements

### Requirement: La fila de un proceso
Cada fila del CRM SHALL mostrar el nombre con la propiedad y la dirección debajo, la etapa, el
próximo paso, el último contacto, en las vistas de coordinación y del dueño el asesor, y en todas
las vistas del CRM (abiertos y cerrados) cuándo entró. Toda la fila SHALL ser un solo enlace a la ficha de contacto. La etapa SHALL ir como un
punto del color de su columna del tablero y su nombre, sin chip ni fondo.

#### Scenario: Fila de una solicitud con una llamada sin atender
- **WHEN** la coordinadora mira a Sofía Lanús, una solicitud de un PH de 4 ambientes en Colegiales, Conesa 1250, que entró hoy a las 9:05, a la que llamó hace una hora sin que atienda y que tiene la "Llamada 2" para mañana a las 10:00
- **THEN** la fila dice, en este orden, "Sofía Lanús" con "PH 4 amb · Colegiales · Conesa 1250", la etapa "Solicitud", el próximo paso "Llamada 2" con "Mañana 10:00", el último contacto "hace 1 h" con "Llamada · no atendió", y "hoy 9:05" en Entró

#### Scenario: Proceso sin tipo de propiedad
- **WHEN** un proceso no tiene cargado el tipo de propiedad ni los ambientes, y es de Villa Crespo, Thames 640
- **THEN** el renglón de abajo dice "Villa Crespo · Thames 640"

#### Scenario: Tocar la fila
- **WHEN** se toca cualquier parte de la fila
- **THEN** se abre la ficha de contacto de esa persona; un lector de pantalla la anuncia como "Abrir la ficha de {nombre}"

#### Scenario: Proceso sin contacto vinculado
- **WHEN** se toca la fila de un proceso que no tiene contacto
- **THEN** se abre la pantalla de ese proceso (`/pipeline/<id>`)

#### Scenario: Etapa sin color
- **WHEN** se mira una fila en Coordinada y otra en Captada
- **THEN** la de Coordinada muestra un punto del mismo color que la columna Coordinada del tablero y el texto "Coordinada", y la de Captada un punto gris y el texto "Captada"; ninguna lleva chip ni fondo (el nombre del escenario es el de siempre: la etapa ya no es un chip de color)

### Requirement: La cartera en el celular
A 390 px la cartera SHALL verse sin desplazamiento horizontal ni texto cortado, con cada fila
como tarjeta, el buscador a la vista y el resto de los filtros en la hoja "Filtros". Todo lo
tocable SHALL medir al menos 44 px y los campos usar letra de 16 px o más. Cuando la lista
tiene ancho para las columnas SHALL leerse como tabla con cabecera.

#### Scenario: Coordinadora en el celular
- **WHEN** la coordinadora abre el CRM a 390 × 844 px
- **THEN** ve el título, el selector de abiertos y cerrados, la barra de etapas, el buscador y el botón "Filtros", y las filas como tarjetas con "Próximo paso", "Último contacto", "Asesor" y "Entró" escritos a la izquierda de cada dato, sin desplazamiento horizontal

#### Scenario: Filtros en el celular
- **WHEN** toca "Filtros", elige el origen "Referido" y toca "Ver resultados"
- **THEN** la hoja se cierra, el botón dice "Filtros" con un 1 y la lista muestra solo los referidos; la hoja también tiene "Limpiar filtros"

#### Scenario: Tabla en la computadora
- **WHEN** se abre el CRM a 1280 px con el menú lateral abierto
- **THEN** la lista se lee como tabla, con las columnas "Persona y propiedad", "Etapa", "Próximo paso", "Último contacto", donde corresponde "Asesor", y "Entró"

### Requirement: Contactos por rol
`/contacts` SHALL mostrar a las personas con la misma fila que el CRM, con "Proceso" (etapa y
origen) en lugar de "Etapa" y el teléfono en el renglón de abajo. Coordinación, admin y dueño
SHALL ver a todas las personas; el asesor solo sus contactos, con la misma regla de acceso que
la ficha. Toda la fila SHALL abrir la ficha.

#### Scenario: Textos de Contactos
- **WHEN** una coordinadora y un asesor abren `/contacts`
- **THEN** la coordinadora lee "Todas las personas cargadas, con su proceso, el último contacto y el próximo paso." y el asesor "Tus contactos: asignados a vos, cargados por vos o con un proceso o tasación tuyos."

#### Scenario: Asesor en Contactos
- **WHEN** un asesor abre `/contacts`
- **THEN** ve las personas asignadas a él, las que cargó él y las que tienen un proceso o una tasación a su nombre, y ninguna otra

#### Scenario: Contacto del embudo de un proceso del asesor
- **WHEN** una persona entró por el embudo sin asesor en su contacto y tiene un proceso asignado al asesor
- **THEN** el asesor la ve en Contactos

#### Scenario: Cabecera de Contactos
- **WHEN** se mira la lista de Contactos a 1280 px
- **THEN** las columnas dicen "Persona", "Proceso", "Próximo paso", "Último contacto" y, salvo para el asesor, "Asesor", sin "Entró"; en "Sin proceso abierto", la tercera dice "Cierre / próximo paso"

#### Scenario: Persona sin ningún proceso
- **WHEN** una persona no tiene ningún proceso
- **THEN** su fila dice "Sin proceso" (para el asesor, "Sin proceso tuyo") en la columna Proceso y aparece en "Sin proceso abierto"

#### Scenario: El asesor solo ve sus procesos en Contactos
- **WHEN** un asesor mira a una persona que tiene un proceso suyo y otro más nuevo de otro asesor
- **THEN** la fila muestra el proceso suyo, y la respuesta por la red no trae nada del proceso del otro asesor

#### Scenario: Qué proceso muestra una persona con varios
- **WHEN** una persona tiene un proceso abierto y uno cerrado más nuevo
- **THEN** su fila muestra el abierto; si no tiene ninguno abierto, el cerrado más reciente

## ADDED Requirements

### Requirement: Cuándo entró
La lista del CRM SHALL tener una columna "Entró" con el momento en que se creó el proceso, en
hora argentina: "hoy 10:12", "ayer 18:40", "hace 3 días" hasta los 6 días, y desde los 7 la
fecha ("12 nov"; con el año si no es el actual), o "—" si la fecha no se entiende. La fecha y
hora exactas SHALL verse al pasar el mouse; en el celular el dato va rotulado "Entró". La tarjeta
del tablero SHALL decirlo igual. Contactos no tiene esta columna.

#### Scenario: Entró hoy
- **WHEN** un proceso se creó hoy a las 10:12
- **THEN** la columna Entró dice "hoy 10:12"

#### Scenario: Entró el año pasado
- **WHEN** un proceso se creó el 3 de marzo de 2025
- **THEN** la columna Entró dice "3 mar 2025"

#### Scenario: Igual en la tarjeta
- **WHEN** Rubén pidió la tasación hoy a las 9:05
- **THEN** en la lista dice "hoy 9:05" y su tarjeta del tablero "Entró hoy 9:05"

#### Scenario: En el celular
- **WHEN** se mira la lista a 390 px
- **THEN** la tarjeta muestra "Entró" a la izquierda del dato, como "Próximo paso" y "Último contacto"

### Requirement: Sin direcciones provisorias en la fila
Cuando la persona no dejó la dirección, el sistema guarda un texto provisorio con su nombre
("Solicitud de tasación — Diego", "[Importado GHL] Carla"). Las filas del CRM y de Contactos
SHALL NOT mostrarlo y el buscador SHALL NOT encontrar por él. Si no queda nada que decir de la
propiedad, la fila del CRM SHALL decir el origen si es uno conocido. El dato guardado no cambia.

#### Scenario: Solicitud del embudo sin dirección
- **WHEN** Diego pidió una tasación sin dejar la dirección ni los datos de la propiedad
- **THEN** su fila dice "Diego" y debajo "Embudo", no "Solicitud de tasación — Diego"

#### Scenario: Importado con datos de la propiedad
- **WHEN** un proceso importado tiene "Casa 3 amb · Villa Ballester" y como dirección "[Importado GHL] Carla"
- **THEN** el renglón de abajo dice "Casa 3 amb · Villa Ballester"

#### Scenario: Clase gratuita sin dirección
- **WHEN** Ana se anotó a la clase gratuita sin dejar dirección ("Clase Gratuita — Ana")
- **THEN** su fila dice "Ana" y debajo "Clase gratuita"

#### Scenario: Origen desconocido
- **WHEN** un proceso sin origen tiene como dirección "[Importado GHL] Carla" y no tiene datos de la propiedad
- **THEN** su fila dice "Carla" sin renglón de abajo

#### Scenario: En Contactos
- **WHEN** Diego aparece en Contactos con su teléfono 11 5555 0142 y la dirección provisoria
- **THEN** debajo del nombre dice "11 5555 0142", sin "Solicitud de tasación"

#### Scenario: Buscar
- **WHEN** se busca "Diego" o la calle real de otro proceso, y después "tasación"
- **THEN** las dos primeras búsquedas encuentran como siempre; "tasación" no trae a las personas que solo tenían esa palabra en la dirección provisoria
