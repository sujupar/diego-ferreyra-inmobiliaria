## MODIFIED Requirements

### Requirement: Trabados +30 días
"Trabados +30 días" SHALL contar los días sin movimiento desde la fecha más reciente entre la entrada, el inicio del registro de contactos (26/11/2026), el último contacto y la tasación pasada.

#### Scenario: Solicitud vieja sin llamadas registradas
- **WHEN** una solicitud entró en agosto y no tiene llamadas registradas, y hoy es 4/12/2026
- **THEN** no cuenta como trabada (pasaron 8 días desde el inicio del registro)
