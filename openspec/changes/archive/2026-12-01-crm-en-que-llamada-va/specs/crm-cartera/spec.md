## MODIFIED Requirements

### Requirement: La fila de un proceso
Cada fila del CRM SHALL mostrar el nombre con la propiedad y la dirección debajo, la etapa, el
próximo paso, en coordinación y dueño en qué llamada va, el último contacto, en esas vistas el
asesor, y en todas las vistas del CRM (abiertos y cerrados) cuándo entró. Toda la fila SHALL ser
un enlace a la ficha. La etapa SHALL ir como punto del color de su columna y su nombre, sin chip ni fondo.

#### Scenario: Fila de una solicitud con una llamada sin atender
- **WHEN** la coordinadora mira a Sofía Lanús, una solicitud de un PH de 4 ambientes en Colegiales, Conesa 1250, que entró hoy a las 9:05, a la que llamó hace una hora sin que atienda y que tiene la "Llamada 2" para mañana a las 10:00
- **THEN** la fila dice, en este orden, "Sofía Lanús" con "PH 4 amb · Colegiales · Conesa 1250", la etapa "Solicitud", el próximo paso "Llamada 2" con "Mañana 10:00", "1 de 3" en Llamadas, el último contacto "hace 1 h" con "Llamada · no atendió", y "hoy 9:05" en Entró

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

### Requirement: La tarjeta dice qué hacer
Cada tarjeta SHALL mostrar las iniciales, el nombre, la propiedad, el próximo paso con su
vencimiento (con texto además del color cuando venció), un dato de tiempo (en Solicitud cuándo
entró; en las demás el último contacto), el origen y, salvo en la vista del asesor, el asesor.
En la columna Solicitud SHALL mostrar también en qué llamada va. Toda la tarjeta SHALL abrir la
ficha.

#### Scenario: Solicitud con una llamada sin atender
- **WHEN** a Rubén se lo llamó una vez sin que atienda y su Llamada 2 es hoy a las 13:30
- **THEN** su tarjeta dice "Llamada 2" con "Hoy 13:30", "1 de 3 llamadas sin atender" y "Entró hoy 9:05"

#### Scenario: Vencida
- **WHEN** la próxima llamada de una persona venció hace 2 horas
- **THEN** su tarjeta la muestra en rojo con el texto "Vencida hace 2 h"

### Requirement: La cartera en el celular
A 390 px la cartera SHALL verse sin desplazamiento horizontal ni texto cortado, con cada fila
como tarjeta, el buscador a la vista y el resto de los filtros en la hoja "Filtros". Todo lo
tocable SHALL medir al menos 44 px y los campos usar letra de 16 px o más. Cuando la lista
tiene ancho para las columnas SHALL leerse como tabla con cabecera.

#### Scenario: Coordinadora en el celular
- **WHEN** la coordinadora abre el CRM a 390 × 844 px
- **THEN** ve el título, el selector de abiertos y cerrados, la barra de etapas, el buscador y el botón "Filtros", y las filas como tarjetas con "Próximo paso", "Llamadas" (en las Solicitudes), "Último contacto", "Asesor" y "Entró" escritos a la izquierda de cada dato, sin desplazamiento horizontal

#### Scenario: Filtros en el celular
- **WHEN** toca "Filtros", elige el origen "Referido" y toca "Ver resultados"
- **THEN** la hoja se cierra, el botón dice "Filtros" con un 1 y la lista muestra solo los referidos; la hoja también tiene "Limpiar filtros"

#### Scenario: Tabla en la computadora
- **WHEN** se abre el CRM a 1280 px con el menú lateral abierto
- **THEN** la lista se lee como tabla, con las columnas "Persona y propiedad", "Etapa", "Próximo paso", donde corresponde "Llamadas", "Último contacto", donde corresponde "Asesor", y "Entró"

## ADDED Requirements

### Requirement: En qué llamada va
Para cada Solicitud, el CRM SHALL decir en qué punto de la cadencia de la coordinación está,
contado de las llamadas y WhatsApp registrados del proceso con la misma regla que decide la tarea
siguiente: las llamadas sin atender seguidas desde la última atendida y si en esa racha ya salió
el WhatsApp. NO SHALL leerse del título de una tarea. En las demás etapas la columna dice "—".

#### Scenario: Ninguna llamada
- **WHEN** Marcela pidió la tasación hace 28 minutos y nadie la llamó
- **THEN** Llamadas dice "Sin llamar", con los tres puntos vacíos

#### Scenario: Dos sin atender
- **WHEN** a Lucía se la llamó dos veces y no atendió ninguna
- **THEN** Llamadas dice "2 de 3", con dos puntos llenos; al pasar el mouse, "2 de 3 llamadas sin atender"

#### Scenario: WhatsApp enviado
- **WHEN** a Gustavo se lo llamó tres veces sin que atienda y después se le mandó el WhatsApp
- **THEN** Llamadas dice "WhatsApp", con los tres puntos llenos y el de WhatsApp en verde; al pasar el mouse, "3 llamadas sin atender y WhatsApp enviado"

#### Scenario: La última fue atendida
- **WHEN** a Norberto lo llamaron una vez sin que atienda y en la segunda dijo que lo vuelvan a llamar
- **THEN** Llamadas dice "Volver a llamar", con los puntos vacíos: la racha empieza de nuevo, como en la cadencia

#### Scenario: Número equivocado
- **WHEN** la última llamada de una Solicitud fue "Número equivocado"
- **THEN** Llamadas dice "Número equivocado", no que la persona atendió

#### Scenario: WhatsApp después de una atendida
- **WHEN** a una persona se la llamó, dijo que la vuelvan a llamar y después se le mandó un WhatsApp
- **THEN** Llamadas dice "WhatsApp" con los tres puntos de llamada vacíos y el de WhatsApp lleno

#### Scenario: Anterior al registro
- **WHEN** una Solicitud se creó antes de que empezara el registro de llamadas y no tiene ninguna registrada
- **THEN** Llamadas dice "Sin registro", no "Sin llamar"

#### Scenario: Llamada registrada en otro proceso
- **WHEN** a una persona con dos procesos se la llamó y la llamada quedó en el otro proceso
- **THEN** la fila de esta Solicitud no la cuenta en Llamadas, igual que la cadencia, aunque su último contacto diga "Llamada · no atendió"

#### Scenario: Más de tres
- **WHEN** a una persona se la llamó cuatro veces sin que atienda y no se le mandó WhatsApp
- **THEN** Llamadas dice "4 llamadas", con los tres puntos llenos

#### Scenario: Llamada anulada
- **WHEN** una de las dos llamadas sin atender de Lucía se anuló
- **THEN** Llamadas dice "1 de 3", aunque la tarea "Llamada 3" que ya se había creado siga pendiente (anular no toca las tareas)

#### Scenario: No se pudo leer
- **WHEN** la lectura de llamadas falla o llega al tope de filas
- **THEN** cada Solicitud dice "No se pudo cargar" en Llamadas, nunca "Sin llamar", y arriba de la lista aparece "No se pudieron cargar las llamadas" con "Reintentar"

#### Scenario: Vista del asesor
- **WHEN** un asesor abre la Lista del CRM
- **THEN** no hay columna Llamadas, como no hay columna Asesor, y no se leen sus llamadas
