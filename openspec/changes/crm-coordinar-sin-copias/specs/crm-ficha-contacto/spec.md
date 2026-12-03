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
