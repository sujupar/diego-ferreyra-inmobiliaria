# Spec Delta

## ADDED Requirements

### Requirement: Tablero de tarjetas por etapa
El CRM SHALL abrirse en un tablero con una columna por etapa del embudo que ve cada rol
(coordinación: Solicitud, Coordinada, No realizada; asesor: las del embudo con procesos
suyos; dueño y admin: Solicitud, Coordinada, No realizada, Realizada, Entregada y
Seguimiento), con su nombre y su cantidad, y SHALL ofrecer "Tablero / Lista". Clase gratuita,
Comprador y los cerrados se ven en la Lista. Los filtros de la cartera valen igual en el
tablero.

#### Scenario: Entrar al CRM
- **WHEN** el admin abre el CRM
- **THEN** ve el tablero con las seis columnas del embudo y el botón "Tablero / Lista" con Tablero elegido

#### Scenario: Pasar a la lista
- **WHEN** toca "Lista"
- **THEN** ve la lista de siempre, la dirección dice `modo=lista` y al recargar sigue en la lista

#### Scenario: Filtro de asesor
- **WHEN** en el tablero elige el asesor Lucas
- **THEN** cada columna muestra solo los procesos de Lucas y su cantidad cambia

### Requirement: La tarjeta dice qué hacer
Cada tarjeta SHALL mostrar las iniciales, el nombre, la propiedad, el próximo paso con su
vencimiento (con texto además del color cuando venció), en una solicitud en qué llamada va
(de 3, y el WhatsApp si se marcó), un dato de tiempo (en Solicitud cuándo entró; en las demás
el último contacto), el origen y el asesor. Toda la tarjeta SHALL abrir la ficha.

#### Scenario: Solicitud con una llamada sin atender
- **WHEN** a Rubén se lo llamó una vez sin que atienda y su Llamada 2 es hoy a las 13:30
- **THEN** su tarjeta dice "Llamada 2" con "Hoy 13:30", muestra 1 de 3 llamadas hechas y "Entró hoy 9:05"

#### Scenario: Vencida
- **WHEN** la próxima llamada de una persona venció hace 2 horas
- **THEN** su tarjeta la muestra en rojo con el texto "Vencida hace 2 h"

### Requirement: Orden, páginas y trabados en cada columna
Cada columna SHALL ordenar sus tarjetas según "Ordenar por" (por defecto los más nuevos
primero), mostrar 20 y ofrecer "Ver N más", y SHALL plegar al pie los trabados de más de 30
días sin movimiento con "Trabados +30 días · N", que los despliega.

#### Scenario: Columna larga
- **WHEN** Seguimiento tiene 100 procesos abiertos, 5 de ellos trabados
- **THEN** se ven 20 tarjetas, "Ver 75 más" y "Trabados +30 días · 5"

### Requirement: Números de arriba
El dueño y la coordinación SHALL ver arriba del tablero y de la lista: Sin primer contacto,
Llamadas vencidas, Tasaciones hoy y mañana, Sin asesor (solo dueño) y Trabados +30 días, cada
uno con su cantidad. Sin primer contacto y Sin asesor SHALL llevar a la Lista con ese filtro.
Reemplazan al bloque "Lo que está trabado".

#### Scenario: Filtrar desde un número
- **WHEN** el dueño toca "Sin primer contacto · 3"
- **THEN** pasa a la Lista con el filtro "Sin primer contacto" puesto

### Requirement: El tablero en el celular
En pantallas angostas el tablero SHALL mostrar una pestaña por etapa con su cantidad y una
sola columna por vez, con las tarjetas a lo ancho.

#### Scenario: Cambiar de etapa en el celular
- **WHEN** la coordinadora toca la pestaña "Coordinada · 14"
- **THEN** ve las tarjetas de Coordinada y la pestaña queda marcada
