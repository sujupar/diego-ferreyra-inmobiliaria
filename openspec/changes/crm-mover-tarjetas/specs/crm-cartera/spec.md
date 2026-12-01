# Spec Delta

## ADDED Requirements

### Requirement: Mover una tarjeta de etapa
En el tablero, quien puede avanzar procesos SHALL poder pasar una tarjeta a otra etapa
arrastrándola a otra columna (desde una asa, para no confundirlo con abrir la ficha) o con el
botón "Mover" de la tarjeta, que funciona con el teclado y en el celular. Al soltar se abre
la confirmación de ese paso; "Cancelar" deja la tarjeta donde estaba.

#### Scenario: Arrastrar a Coordinada
- **WHEN** la coordinadora arrastra a Marcela Ibáñez de Solicitud a Coordinada
- **THEN** se abre "Pasar a Marcela Ibáñez a Coordinada" con día, hora y asesor, y la tarjeta no cambia de columna hasta confirmar

#### Scenario: Sin arrastrar
- **WHEN** en el celular toca "Mover" en una tarjeta de Solicitud
- **THEN** ve las etapas a las que puede pasar (Coordinada y Descartar) y al elegir una se abre la misma confirmación

### Requirement: Cada paso pide lo de siempre
Mover desde el tablero SHALL hacer exactamente lo mismo que el paso hecho desde el proceso,
con sus datos obligatorios y sus avisos por email. Solo los pasos simples se hacen en la
ventana; los que tienen su propio formulario llevan a él (escenarios).

#### Scenario: Qué pide cada paso
- **WHEN** se suelta una tarjeta en otra etapa
- **THEN** Solicitud → Coordinada pide día y hora (y asesor si quien mueve puede asignarlo); Coordinada → No realizada se confirma; Realizada → Entregada se confirma o lleva a crear la tasación; Coordinada → Realizada, No realizada → Coordinada y Entregada → Seguimiento llevan al proceso, donde se cargan la visita, la fecha nueva o el seguimiento con su tarea

#### Scenario: Coordinar con datos completos
- **WHEN** la coordinadora confirma día 1/12, 11:00 y Tomás Agüero para una solicitud con todos sus datos
- **THEN** el proceso queda Coordinado con esa fecha y ese asesor, al asesor le llega el aviso de siempre y la tarjeta aparece en Coordinada

#### Scenario: Faltan datos para coordinar
- **WHEN** la solicitud no tiene un email válido del cliente o los ambientes de la propiedad
- **THEN** la ventana dice qué falta y ofrece "Completar y coordinar", que abre el formulario de coordinación de ese proceso

#### Scenario: Clase gratuita en Solicitud
- **WHEN** el proceso viene de la clase gratuita o no tiene persona
- **THEN** la ventana ofrece abrir el formulario de coordinación, no coordina en la ventana

#### Scenario: Entregar con la tasación creada
- **WHEN** arrastra una tarjeta de Realizada a Entregada y la tasación ya está creada
- **THEN** la ventana avisa "Al cliente le llega el email con la tasación" y al confirmar el proceso pasa a Entregada

#### Scenario: Realizada sin datos de la visita
- **WHEN** arrastra una tarjeta de Coordinada a Realizada
- **THEN** la ventana explica que hay que cargar los datos de la visita y ofrece abrirlos; el proceso no cambia de etapa hasta que se carguen

#### Scenario: Las notas no se pierden
- **WHEN** se confirma cualquier paso desde el tablero
- **THEN** las notas que ya tenía el proceso siguen intactas

### Requirement: Descartar desde el tablero
El tablero SHALL ofrecer "Descartar" (una zona al pie al arrastrar, y una opción en "Mover")
que pide el motivo antes de cerrar el proceso.

#### Scenario: Descartar
- **WHEN** suelta una tarjeta en "Descartar" y escribe "Ya vendió con otra inmobiliaria"
- **THEN** el proceso queda Descartado, el motivo se agrega debajo de sus notas, la tarjeta sale del tablero y el aviso ofrece "Deshacer"

#### Scenario: Sin motivo
- **WHEN** intenta confirmar el descarte sin motivo
- **THEN** no se descarta y se lee "Escribí el motivo"

### Requirement: Movimientos que no se hacen desde el tablero
Un movimiento para atrás o que saltea etapas SHALL NOT hacerse desde el tablero: la tarjeta
vuelve a su lugar y se ofrece abrir el proceso. Si el proceso ya no está en la etapa de la
tarjeta (alguien lo cambió), el servidor SHALL responder "El proceso cambió" sin moverlo. Un
error (datos del cliente incompletos, sin permiso) SHALL decirse con su texto y, si faltan
datos del cliente, ofrecer completarlos; la tarjeta queda donde estaba.

#### Scenario: Tarjeta vieja
- **WHEN** la tarjeta sigue en Coordinada pero otra persona ya marcó la visita realizada, y se la arrastra a No realizada
- **THEN** el proceso no cambia y se lee "El proceso cambió: actualizá el tablero"

#### Scenario: Para atrás
- **WHEN** arrastra una tarjeta de Entregada a Solicitud
- **THEN** la tarjeta vuelve a Entregada y se lee "Ese paso no se hace desde el tablero" con "Abrir el proceso"

### Requirement: Solo se mueve lo que se puede ver
La ruta que avanza etapas SHALL rechazar con 403 a quien no puede tocar ese proceso (la misma
regla que cerrarlo desde la ficha: coordinación, dueño y admin cualquiera; el asesor solo los
suyos), además de exigir el permiso de avanzar. La pantalla SHALL ofrecer mover solo a quien tiene ese permiso.

#### Scenario: Asesor sobre un proceso ajeno
- **WHEN** un asesor pide por la red avanzar un proceso asignado a otro
- **THEN** recibe 403 y el proceso no cambia
