## MODIFIED Requirements

### Requirement: Cuándo suena una tarea
Una tarea pendiente asignada a quien mira SHALL sonar en la campanita desde su momento: a su
hora si tiene hora, o desde las 10:00 de su día si es de todo el día. Las vencidas suenan en
"Vencidas" y las que sonaron sin vencer en "Ahora". Las tareas sin fecha MUST NOT sonar
nunca, y las tareas de otras personas tampoco.

#### Scenario: Todo el día
- **WHEN** a las 10:05 hay una tarea de hoy, todo el día
- **THEN** suma al número y aparece en "Ahora"

#### Scenario: Antes de las 9
- **WHEN** a las 8:30 hay una tarea de hoy, todo el día
- **THEN** no suma al número y aparece en "Lo que viene"

#### Scenario: Antes de las 10
- **WHEN** a las 9:30 hay una tarea de hoy, todo el día
- **THEN** no suma al número y aparece en "Lo que viene"

#### Scenario: Con hora que pasó
- **WHEN** a las 11:00 hay una tarea de hoy a las 10:30
- **THEN** suma al número y aparece en "Vencidas"

#### Scenario: Tarea de la coordinación vista por un asesor
- **WHEN** hay tareas vencidas de la coordinación y un asesor mira su campanita
- **THEN** no las cuenta

### Requirement: Número y panel
El número SHALL ser la cantidad de tareas que suenan, con "99+" como tope. El panel MUST
listar "Vencidas" y "Ahora" con "Completar" y "Posponer" en cada una, y debajo "Lo que viene":
las 3 próximas que todavía no sonaron, sin acciones y sin sumar al número.

#### Scenario: Completar desde el panel
- **WHEN** se toca "Completar" en un aviso
- **THEN** la tarea se completa, el número baja en uno y el aviso ofrece "Deshacer"

#### Scenario: Posponer desde el panel
- **WHEN** se pospone un aviso para mañana a las 10:00
- **THEN** deja de sumar y pasa a "Lo que viene"
