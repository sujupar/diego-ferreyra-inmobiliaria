## MODIFIED Requirements

### Requirement: Identidad visual existente
Las pantallas SHALL usar únicamente los colores, tipografía, radios e íconos que la
plataforma ya define, y ningún significado SHALL depender solo del color. En una lista, la
etapa SHALL mostrarse como punto del color de su columna del tablero (gris si no es columna) y
su nombre, sin fondo; el resto del color de una fila queda para lo vencido (rojo) y lo de hoy
(color de la marca), con texto e ícono.

#### Scenario: Resultado de llamada
- **WHEN** se muestra una llamada en la línea de tiempo
- **THEN** su resultado se lee con ícono y texto ("No atendió", "Agendó"…), además del color

#### Scenario: Tarea vencida
- **WHEN** una tarea está vencida
- **THEN** lo dice con texto ("Vencida hace 2 días"), además del color

#### Scenario: Primera llamada de un lead que entró en horario hábil
- **WHEN** la tarea es la primera llamada de una persona sin llamadas, y esa tarea venció en el mismo momento en que la persona se registró (entró en horario hábil)
- **THEN** dice "Espera hace 28 min" con ícono de reloj, contando desde que se registró, y figura en el grupo Vencidas

#### Scenario: Primera llamada de un lead que entró fuera de horario
- **WHEN** la persona se registró fuera de horario, su primera llamada quedó para las 10:00 del día hábil siguiente y esa hora ya pasó
- **THEN** dice "Vencida hace 1 h", contando desde las 10:00 y no desde que se registró, y figura en el grupo Vencidas

#### Scenario: Etapa en una lista
- **WHEN** se muestra un proceso en Coordinada en una fila del CRM o de Contactos
- **THEN** la etapa se ve con un punto del color de la columna Coordinada del tablero y el texto "Coordinada", sin fondo

#### Scenario: Seguimiento sin movimiento en una fila
- **WHEN** una fila muestra un seguimiento sin movimiento
- **THEN** el tiempo del último contacto va en rojo con un ícono de alerta y el texto "Sin movimiento", no solo en rojo

### Requirement: Fila de proceso
Toda lista de procesos o de personas del CRM SHALL usar la misma fila: avatar con iniciales,
nombre con un renglón secundario, un tercer renglón opcional para la tasación cercana, y las
columnas etapa, próximo paso, último contacto y, si la vista lo pide, asesor y cuándo entró. Toda la fila SHALL ser un único enlace, sin botones adentro (con el modo de
selección activo pasa a ser un único botón que la marca), y leerse como tabla cuando entran
las columnas y como tarjeta cuando no.

#### Scenario: Una sola forma de fila
- **WHEN** se comparan las filas del CRM de la coordinación, del asesor, del dueño y de Contactos
- **THEN** usan la misma pieza, con el mismo orden de datos: persona, etapa (o proceso), próximo paso, último contacto, asesor y, en el CRM, cuándo entró

#### Scenario: Datos de la fila
- **WHEN** se mira una fila
- **THEN** cada dato tiene un texto principal y uno secundario más chico, y la fila termina en una flecha

#### Scenario: Fila en el celular
- **WHEN** se mira una fila a 390 px
- **THEN** se ve como tarjeta, con "Próximo paso", "Último contacto", "Asesor" y, en el CRM, "Entró" escritos a la izquierda de cada dato, sin texto cortado
