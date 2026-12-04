## ADDED Requirements

### Requirement: Trabados del embudo
El número "Trabados +30 días" de arriba del tablero y su filtro SHALL contar solo procesos de las
etapas del embudo (Solicitud a Seguimiento).

#### Scenario: Clase gratuita vieja
- **WHEN** hay una clase gratuita sin movimiento hace dos meses
- **THEN** no suma en "Trabados +30 días"
