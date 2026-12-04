## ADDED Requirements

### Requirement: Descartar desde Completar clientes
La página de tasaciones sin cliente SHALL ofrecer "Descartar" con un motivo.

#### Scenario: Ya la vendió
- **WHEN** Diego elige "Descartar" y el motivo "Ya la vendió o la tasó con otro"
- **THEN** el proceso se descarta con ese motivo, no suma pérdidas del mes y se puede deshacer desde Limpieza
