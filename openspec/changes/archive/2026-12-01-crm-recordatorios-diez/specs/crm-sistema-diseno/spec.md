## MODIFIED Requirements

### Requirement: Campanita
La campanita SHALL vivir en la barra superior en todos los anchos, mostrar la cantidad de
avisos (con "99+" como tope visual) y abrirse como panel en escritorio y como hoja a
pantalla completa en celular. El número SHALL contar solo las tareas vencidas o de ahora
de quien mira, agrupadas en "Vencidas" y "Ahora". Las tareas sin fecha nunca avisan.

#### Scenario: Sin avisos
- **WHEN** no hay tareas que avisar
- **THEN** la campanita no muestra número y al abrirla dice que está todo al día

#### Scenario: Tarea de mañana
- **WHEN** se registra un "No atendió" y se crea la "Llamada 2" para el día hábil siguiente
- **THEN** esa tarea no suma al número y aparece en "Lo que viene", con la aclaración de que avisa a su hora

#### Scenario: Completar desde la campanita
- **WHEN** se toca "Completar" en un aviso
- **THEN** la tarea se completa, el número baja en uno y se ofrece "Deshacer"

#### Scenario: Posponer desde la campanita
- **WHEN** se toca "Posponer" en un aviso
- **THEN** se ofrecen "En 1 hora", "Mañana a las 10:00" y "Elegir día y hora", y al elegir una la tarea deja de contar hasta ese momento
