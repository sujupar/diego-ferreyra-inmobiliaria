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
con sus datos obligatorios y sus avisos por email (qué pide cada paso: escenarios).

#### Scenario: Qué pide cada paso
- **WHEN** se suelta una tarjeta en otra etapa
- **THEN** Solicitud → Coordinada pide día, hora y asesor; Coordinada → No realizada se confirma; No realizada → Coordinada pide día y hora; Coordinada → Realizada lleva a cargar los datos de la visita; Realizada → Entregada se confirma o lleva a crear la tasación; Entregada → Seguimiento pide una nota

#### Scenario: Coordinar con datos completos
- **WHEN** confirma día 1/12, 11:00 y Tomás Agüero para una solicitud con todos sus datos
- **THEN** el proceso queda Coordinado con esa fecha y ese asesor, al asesor le llega el aviso de siempre y la tarjeta aparece en Coordinada

#### Scenario: Faltan datos para coordinar
- **WHEN** la solicitud no tiene email del cliente o ambientes de la propiedad
- **THEN** la ventana dice qué falta y ofrece "Completar y coordinar", que abre el formulario de coordinación de ese proceso

#### Scenario: Entregar con la tasación creada
- **WHEN** arrastra una tarjeta de Realizada a Entregada y la tasación ya está creada
- **THEN** la ventana avisa "Al cliente le llega el email con la tasación" y al confirmar el proceso pasa a Entregada

#### Scenario: Realizada sin datos de la visita
- **WHEN** arrastra una tarjeta de Coordinada a Realizada
- **THEN** la ventana explica que hay que cargar los datos de la visita y ofrece abrirlos; el proceso no cambia de etapa hasta que se carguen

### Requirement: Descartar desde el tablero
El tablero SHALL ofrecer "Descartar" (una zona al pie al arrastrar, y una opción en "Mover")
que pide el motivo antes de cerrar el proceso.

#### Scenario: Descartar
- **WHEN** suelta una tarjeta en "Descartar" y escribe "Ya vendió con otra inmobiliaria"
- **THEN** el proceso queda Descartado con ese motivo en sus notas y la tarjeta sale del tablero

#### Scenario: Sin motivo
- **WHEN** intenta confirmar el descarte sin motivo
- **THEN** no se descarta y se lee "Escribí el motivo"

### Requirement: Movimientos que no se hacen desde el tablero
Un movimiento para atrás o que saltea etapas SHALL NOT hacerse desde el tablero: la tarjeta
vuelve a su lugar y se ofrece abrir el proceso. Un error del servidor (datos incompletos,
sin permiso, el proceso cambió) SHALL decirse con su texto y dejar la tarjeta donde estaba.

#### Scenario: Para atrás
- **WHEN** arrastra una tarjeta de Entregada a Solicitud
- **THEN** la tarjeta vuelve a Entregada y se lee "Ese paso no se hace desde el tablero" con "Abrir el proceso"

### Requirement: Solo se mueve lo que se puede ver
La ruta que avanza etapas SHALL rechazar con 403 a quien no puede ver ese proceso, además de
exigir el permiso de avanzar. La pantalla SHALL ofrecer mover solo a quien tiene ese permiso.

#### Scenario: Asesor sobre un proceso ajeno
- **WHEN** un asesor pide por la red avanzar un proceso asignado a otro
- **THEN** recibe 403 y el proceso no cambia
