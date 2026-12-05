# crm-procesos Specification

## Purpose
TBD - created by archiving change crm-un-proceso-por-recorrido. Update Purpose after archive.

## Requirements

### Requirement: Un proceso por recorrido
Una persona SHALL tener un único proceso por propiedad que recorre todas las etapas desde la solicitud.

#### Scenario: Recorrido partido
- **WHEN** una persona tiene una solicitud que nunca avanzó y otro proceso posterior coordinado o más avanzado de la misma propiedad
- **THEN** quedan unidos en el avanzado, con la fecha de entrada y el anuncio de la solicitud original

#### Scenario: Formulario repetido
- **WHEN** una persona con un proceso de tasación abierto vuelve a completar el formulario
- **THEN** no se crea otro proceso y el envío queda registrado como actividad del que existe
- **AND** no se repiten el email de nueva solicitud ni la tarea de coordinación, y la conversión a Meta se registra igual

#### Scenario: Formulario repetido con la visita ya coordinada
- **WHEN** el proceso abierto ya pasó de Solicitud
- **THEN** tampoco se manda el WhatsApp de bienvenida

#### Scenario: Formulario después de un proceso cerrado
- **WHEN** el único proceso de la persona está perdido o captado
- **THEN** se crea un proceso nuevo con todos sus avisos

#### Scenario: Propiedades distintas
- **WHEN** la misma persona tiene dos procesos con direcciones reales distintas
- **THEN** no se unen

### Requirement: Precio tasado promedio por semana
El Tablero de métricas SHALL mostrar, por semana del período, cuántas tasaciones atadas a un proceso se cargaron y su valor promedio, más bajo y más alto en USD.

#### Scenario: Semana con tasaciones
- **WHEN** en una semana del período se cargaron tasaciones con valor en USD
- **THEN** la fila de esa semana muestra la cantidad, el promedio, la más baja y la más alta

#### Scenario: Tasación sin valor en dólares
- **WHEN** una tasación del período no tiene valor o está en otra moneda
- **THEN** no entra al promedio y se avisa cuántas quedaron afuera
