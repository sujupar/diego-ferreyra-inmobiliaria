## ADDED Requirements

### Requirement: Coordinar no duplica una solicitud abierta
Al coordinar sin indicar un proceso, el sistema SHALL buscar las solicitudes abiertas de esa
persona que quien coordina puede convertir y, si hay, MUST NOT crear nada hasta que elija
entre coordinar una de ellas o abrir otro proceso.

#### Scenario: La persona ya tiene una solicitud
- **WHEN** una coordinadora coordina desde el formulario en blanco con el email o el teléfono de alguien que tiene una solicitud abierta
- **THEN** se le muestra esa solicitud (persona, propiedad y día en que llegó), no se creó ni cambió nada, y lo escrito sigue en el formulario

#### Scenario: Es la misma propiedad
- **WHEN** elige coordinar esa solicitud
- **THEN** esa misma solicitud pasa a Coordinada con los datos del formulario y no existe un segundo proceso

#### Scenario: Es otra propiedad
- **WHEN** elige que es otra propiedad
- **THEN** se crea un proceso nuevo y la solicitud queda como estaba

#### Scenario: Solicitud que el asesor no puede ver
- **WHEN** un asesor coordina a una persona cuya solicitud es de otro o no tiene asesor
- **THEN** el proceso nuevo se crea como siempre y no se le muestra nada de esa solicitud

#### Scenario: Lead de la clase gratuita
- **WHEN** la persona solo tiene un proceso de la clase gratuita
- **THEN** se coordina como un proceso nuevo, sin preguntar

#### Scenario: Desde la ficha, con la clase gratuita más nueva que la solicitud
- **WHEN** coordina con el contacto de la ficha y ese contacto tiene una solicitud abierta más vieja
- **THEN** también se le pregunta, mirando solo ese contacto

#### Scenario: La solicitud está en otro contacto con el mismo email o teléfono
- **WHEN** la persona está cargada dos veces, o dos personas comparten el teléfono
- **THEN** la ventana muestra a nombre de quién está cada solicitud; si elige una, los datos del formulario quedan en el contacto de esa solicitud y el origen de la solicitud no cambia

#### Scenario: No se pudo mirar si hay solicitudes
- **WHEN** la consulta falla
- **THEN** responde error sin crear ni cambiar nada

#### Scenario: Doble clic en la ventana
- **WHEN** se toca dos veces seguidas una de las opciones
- **THEN** sale un solo pedido

## MODIFIED Requirements

### Requirement: Coordinar la tasación sin duplicar el proceso
Desde la ficha, "Coordinar tasación" SHALL abrir el formulario de coordinación de hoy con
los datos de la persona y de su solicitud ya cargados, y al guardarlo la misma solicitud
SHALL pasar a Coordinada, sin crear un segundo proceso ni un segundo contacto. Una solicitud
la puede convertir un coordinador, un admin o un dueño, y un asesor solo si está asignada a él.

#### Scenario: Formulario precargado
- **WHEN** una coordinadora toca "Coordinar tasación", en el aviso o en el bloque "Procesos", en la ficha de un contacto con una solicitud abierta
- **THEN** se abre el formulario "Coordinar Tasación" con nombre, teléfono, email, dirección, barrio, tipo y ambientes ya completos con lo que se conoce; el campo de notas arranca vacío

#### Scenario: La solicitud se convierte
- **WHEN** se completa día, hora y asesor en ese formulario y se guarda
- **THEN** el contacto sigue teniendo un solo proceso, ahora en etapa `scheduled` con ese día, hora y asesor, y se generan el aviso y la tarea al asesor igual que en una coordinación de hoy

#### Scenario: Las notas de la solicitud no se pierden
- **WHEN** se convierte una solicitud que ya tenía notas (el mensaje que dejó la persona, lo que anotó el agente de WhatsApp o el texto de una importación), con el campo de notas del formulario vacío o con un texto nuevo
- **THEN** las notas anteriores siguen en el proceso, enteras; si se escribió un texto nuevo queda agregado al final, y si el campo quedó vacío las notas no cambian

#### Scenario: Queda anotado quién coordinó
- **WHEN** una coordinadora convierte una solicitud del embudo, que no tenía cargado quién la creó
- **THEN** el proceso queda con esa coordinadora como quien lo coordinó, el email de aviso la nombra y le llega su confirmación, y el origen del proceso sigue siendo `embudo`

#### Scenario: Proceso que viene de la clase gratuita
- **WHEN** se envía por la red la conversión de un proceso cuyo origen es `clase_gratuita`
- **THEN** responde 409, el proceso no cambia y no sale ningún email; y la ficha de ese contacto ofrece "Coordinar tasación" como proceso nuevo, no como conversión

#### Scenario: Solicitud sin día
- **WHEN** el proceso activo está en etapa `scheduled` sin día cargado y se coordina desde la ficha
- **THEN** ese mismo proceso queda con día, hora y asesor, y no se crea otro

#### Scenario: Se corrige el email en el formulario
- **WHEN** en el formulario precargado se cambia el email o el teléfono de la persona y se guarda
- **THEN** el proceso sigue ligado al mismo contacto, ese contacto queda con el email y el teléfono nuevos, y no se creó ningún contacto nuevo

#### Scenario: El email corregido ya es de otro contacto
- **WHEN** en el formulario precargado se escribe un email o un teléfono que ya tiene otro contacto y se guarda
- **THEN** la tasación queda coordinada sobre el contacto del proceso, el otro contacto no se modifica, y la pantalla avisa "Ya hay otro contacto con ese email o teléfono: revisá si es la misma persona"

#### Scenario: Conversión pedida sin día
- **WHEN** llega por la red la conversión de una solicitud sin el día de la tasación, o con el día mal escrito
- **THEN** responde 400, el proceso sigue en Solicitud y no sale ningún email

#### Scenario: Solicitud sin persona vinculada
- **WHEN** llega por la red la conversión de una solicitud que no tiene contacto vinculado
- **THEN** responde 409, el proceso no cambia, no se crea ningún contacto y no sale ningún email

#### Scenario: El asesor de la tasación puede abrir la ficha
- **WHEN** se coordina la tasación de un contacto que no tenía asesor asignado
- **THEN** el asesor de la tasación puede abrir la ficha de ese contacto, porque el proceso está a su nombre, y el `assigned_to` del contacto no cambia

#### Scenario: La solicitud ya no está en Solicitud
- **WHEN** se guarda el formulario, con el email de la persona corregido, y el proceso ya había sido movido por otra persona
- **THEN** no se modifica nada, tampoco el email del contacto, y la pantalla avisa "El proceso ya cambió de etapa"

#### Scenario: Conversión pedida sobre un proceso que ya estaba coordinado
- **WHEN** quien puede ver ese proceso envía por la red la conversión de un proceso que ya está en Coordinada o en una etapa posterior
- **THEN** responde 409 con "El proceso ya cambió de etapa", y no 404; el proceso y el contacto no cambian y no sale ningún email

#### Scenario: Asesor intenta convertir una solicitud ajena
- **WHEN** un asesor envía por la red la conversión de una solicitud que no está asignada a él
- **THEN** responde 404, el proceso no cambia y no queda a su nombre; el permiso se mira antes que la etapa y el origen, así que la respuesta es 404 también si ese proceso ya estaba coordinado o viene de la clase gratuita

#### Scenario: Quien no puede convertir no ve el botón
- **WHEN** el proceso ya está en Coordinada o en una etapa posterior, o viene de la clase gratuita, o quien mira es un asesor y la solicitud no está asignada a él
- **THEN** la ficha no muestra para ese proceso el botón "Coordinar tasación" que convierte la solicitud, ni en el aviso ni en "Procesos"

#### Scenario: Persona sin solicitud abierta
- **WHEN** se toca "Coordinar tasación" en el aviso de un contacto sin proceso activo, o con el proceso activo en Clase gratuita
- **THEN** el formulario abre con nombre, teléfono y email cargados y la propiedad vacía, y al guardarlo se crea un proceso nuevo ligado a ese mismo contacto, sin crear otro contacto

#### Scenario: Se completa el email que faltaba
- **WHEN** el contacto no tenía email, se toca "Coordinar tasación", se escribe el email en el formulario y se guarda
- **THEN** el proceso nuevo queda ligado a ese mismo contacto y el contacto queda con ese email

#### Scenario: Pedido con proceso y contacto a la vez
- **WHEN** llega por la red un pedido de coordinación que indica a la vez una solicitud a convertir y un contacto
- **THEN** responde 400 y no se crea ni se modifica nada

#### Scenario: Coordinar sin la ficha sigue igual
- **WHEN** se entra a "Coordinar tasación" desde el menú, sin venir de una ficha
- **THEN** el formulario arranca vacío y crea un proceso nuevo, salvo que la persona ya tenga una solicitud abierta (ver "Coordinar no duplica una solicitud abierta")
