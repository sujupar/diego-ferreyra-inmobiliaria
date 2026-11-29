# Spec Delta

## ADDED Requirements

### Requirement: Tablero de tarjetas por etapa
El CRM SHALL abrirse en un tablero con una columna por etapa del embudo que ve cada rol
(coordinación: Solicitud, Coordinada, No realizada; asesor: las del embudo con procesos
suyos; dueño y admin: Solicitud, Coordinada, No realizada, Realizada, Entregada y
Seguimiento), con su nombre y su cantidad, y SHALL ofrecer "Tablero / Lista". Clase gratuita,
Comprador y los cerrados se ven en la Lista (ver «Lo que queda fuera del tablero»).

#### Scenario: Entrar al CRM
- **WHEN** el admin abre el CRM
- **THEN** ve el tablero con las seis columnas del embudo y el botón "Tablero / Lista" con Tablero elegido

#### Scenario: Pasar a la lista
- **WHEN** toca "Lista"
- **THEN** ve la lista de siempre, la dirección dice `modo=lista` y al recargar sigue en la lista

### Requirement: Lo que queda fuera del tablero
El pie del tablero SHALL avisar lo que solo está en la Lista ("En la Lista: Clase gratuita N ·
Comprador N", cada uno lleva a la Lista con esa etapa). Los filtros valen igual en el tablero
salvo la etapa: no se ofrecen el selector de etapa ni la barra, y con una etapa en la
dirección el CRM muestra la Lista. Cerrados no tiene tablero: ahí el botón no se ofrece.

#### Scenario: Una etapa sin columna
- **WHEN** el dueño abre `/crm?etapa=comprador`
- **THEN** ve la Lista con los compradores, y "Tablero" la saca y vuelve al tablero

#### Scenario: Filtro de asesor
- **WHEN** en el tablero elige el asesor Lucas
- **THEN** cada columna muestra solo los procesos de Lucas y su cantidad cambia

### Requirement: La tarjeta dice qué hacer
Cada tarjeta SHALL mostrar las iniciales, el nombre, la propiedad, el próximo paso con su
vencimiento (con texto además del color cuando venció), un dato de tiempo (en Solicitud cuándo
entró; en las demás el último contacto), el origen y, salvo en la vista del asesor, el asesor.
Toda la tarjeta SHALL abrir la ficha. En qué llamada va NO se muestra en este change: leído del
título de la tarea puede mentir ("4 de 3"); vuelve cuando el servidor cuente la racha.

#### Scenario: Solicitud con una llamada sin atender
- **WHEN** a Rubén se lo llamó una vez sin que atienda y su Llamada 2 es hoy a las 13:30
- **THEN** su tarjeta dice "Llamada 2" con "Hoy 13:30" y "Entró hoy 9:05"

#### Scenario: Vencida
- **WHEN** la próxima llamada de una persona venció hace 2 horas
- **THEN** su tarjeta la muestra en rojo con el texto "Vencida hace 2 h"

### Requirement: Orden, páginas y trabados en cada columna
Cada columna SHALL poner primero lo urgente, con las mismas reglas que los grupos de la Lista
(sin primer contacto, de la que más espera a la que menos; después lo vencido), y después el
resto según "Ordenar por" (por defecto los más nuevos primero). SHALL mostrar 20 y ofrecer "Ver
20 más" con cuántas quedan, y SHALL plegar al pie los trabados de más de 30 días sin movimiento con "Trabados +30
días · N", que despliega de a 20.

#### Scenario: Columna larga
- **WHEN** Seguimiento tiene 100 procesos abiertos, 5 de ellos trabados
- **THEN** se ven 20 tarjetas, "Ver 20 más · quedan 75" y "Trabados +30 días · 5"

#### Scenario: Lo urgente arriba
- **WHEN** en Solicitud hay una persona que espera hace 2 días sin primer contacto y otra que entró hoy con su Llamada 2 para la tarde
- **THEN** la que espera hace 2 días está primera

### Requirement: Números de arriba
En el modo Tablero cada vista SHALL ver arriba sus números, sobre todos sus abiertos sin
colegas y sin los filtros (cuáles, por vista: escenarios).
Los que tienen un filtro en la Lista (Sin primer contacto, Sin asesor, Seguimiento sin
movimiento, Trabados +30 días) SHALL llevar a la Lista con ese filtro.

#### Scenario: Cuáles son
- **WHEN** se abre el tablero
- **THEN** la coordinación ve Sin primer contacto, Llamada o mensaje vencido, Tasaciones hoy y mañana y Trabados +30 días; el asesor Tasaciones de hoy, Tareas vencidas, Sin nada pendiente y Trabados +30 días; el dueño y el admin, en su vista propia, Sin primer contacto, Sin asesor, Seguimiento sin movimiento, Tasaciones hoy y mañana y Trabados +30 días

#### Scenario: Filtrar desde un número
- **WHEN** el dueño toca "Sin primer contacto · 3"
- **THEN** pasa a la Lista con el filtro "Sin primer contacto" puesto

### Requirement: Un número que no se sabe no es cero
Un número de arriba que depende de un dato que no se pudo leer (último contacto o tareas)
SHALL decir "No se pudo contar" con "Reintentar"; si la lectura llegó al tope, SHALL avisar que
los números no son totales.

#### Scenario: Falló el último contacto
- **WHEN** no se pudo leer el último contacto de las personas
- **THEN** "Sin primer contacto" dice "No se pudo contar", no 0

#### Scenario: Ver como
- **WHEN** el dueño mira el CRM como la coordinación
- **THEN** ve los números de la coordinación, sobre los procesos de la coordinación

### Requirement: El tablero en el celular
En pantallas angostas el tablero SHALL mostrar un grupo de botones, uno por etapa con su
cantidad (`aria-pressed`), y una sola columna por vez con las tarjetas a lo ancho. En la
computadora la fila de columnas SHALL poder recorrerse con el teclado (región con nombre y
foco). Todo lo tocable mide al menos 44 px en pantallas táctiles.

#### Scenario: Cambiar de etapa en el celular
- **WHEN** la coordinadora toca la pestaña "Coordinada · 14"
- **THEN** ve las tarjetas de Coordinada y la pestaña queda marcada

## MODIFIED Requirements

### Requirement: Cada rol abre el CRM en la vista de su trabajo
Al abrir `/crm`, un coordinador SHALL ver la vista de la coordinación, un asesor la vista del
asesor, y un admin o un dueño la vista del dueño. Un abogado SHALL ser enviado a
`/properties/review`, y cualquier otro rol SHALL NOT recibir ningún proceso. La vista MUST
decidirla el servidor según el rol de la sesión. El CRM SHALL abrirse en el modo Tablero
(crm-tablero-tarjetas); los grupos, "Lo que está trabado", el orden, las páginas y la tabla que
describe esta spec son los del modo Lista, que sigue igual.

#### Scenario: Coordinadora abre el CRM
- **WHEN** una coordinadora abre `/crm`
- **THEN** ve el título "CRM" con el texto "Solicitudes, coordinadas y no realizadas, ordenadas por lo que hay que hacer primero." y el tablero de la coordinación; en «Lista», la lista agrupada de la coordinación

#### Scenario: Asesor abre el CRM
- **WHEN** un asesor abre `/crm`
- **THEN** ve el título "CRM" con el texto "Tus procesos, ordenados por el próximo paso." y solo procesos asignados a él, en el tablero

#### Scenario: Dueño abre el CRM
- **WHEN** un dueño o un admin abre `/crm`
- **THEN** ve el título "CRM" con el texto "El embudo completo, lo que está trabado y la lista de todos los procesos.", el selector "Ver como", los números de arriba y el tablero; en «Lista», el bloque "Lo que está trabado"

#### Scenario: Abogado intenta entrar
- **WHEN** un abogado abre `/crm` o pide los datos de la cartera por la red
- **THEN** la pantalla lo lleva a `/properties/review` y el pedido de datos responde 403 sin ningún proceso

#### Scenario: Rol sin vista
- **WHEN** un usuario con un rol que no es coordinador, asesor, admin, dueño ni abogado abre `/crm` o pide los datos de la cartera
- **THEN** la pantalla dice "No tenés acceso al CRM" sin ningún dato, y el pedido responde 403 sin ningún proceso
