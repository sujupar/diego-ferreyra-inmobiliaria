## ADDED Requirements

### Requirement: Un proceso por recorrido
Una persona SHALL tener un único proceso por propiedad que recorre todas las etapas desde la solicitud.

#### Scenario: Recorrido partido
- **WHEN** una persona tiene una solicitud que nunca avanzó y otro proceso posterior coordinado o más avanzado de la misma propiedad
- **THEN** quedan unidos en el avanzado, con la fecha de entrada y el anuncio de la solicitud original

#### Scenario: Formulario repetido
- **WHEN** una persona con un proceso de tasación abierto vuelve a completar el formulario
- **THEN** no se crea otro proceso y el envío queda registrado como actividad del que existe

#### Scenario: Propiedades distintas
- **WHEN** la misma persona tiene dos procesos con direcciones reales distintas
- **THEN** no se unen
