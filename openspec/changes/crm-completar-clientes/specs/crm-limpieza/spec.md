## ADDED Requirements

### Requirement: Completar el cliente de tasaciones sin cliente
El sistema SHALL permitir a dueño y admin resolver cada proceso abierto con tasación cuyo contacto
no tiene teléfono ni email: vincular a una persona ya cargada, cargar una nueva o marcarlo sin cliente.

#### Scenario: Vincular a alguien ya cargado
- **WHEN** Diego busca y elige a una persona ya cargada y un asesor
- **THEN** el proceso y la tasación quedan a nombre de esa persona, con ese asesor, las tareas "Actualizar contacto" se cierran, el asesor tiene "Retomar el contacto" para mañana y el contacto de relleno desaparece

#### Scenario: Cargar a alguien nuevo
- **WHEN** completa nombre, teléfono y email
- **THEN** se usa la persona que ya tenga ese email o teléfono, o se crea, y pasa lo mismo que al vincular

#### Scenario: Sin cliente
- **WHEN** marca "Tasación sin cliente"
- **THEN** el proceso se descarta con ese motivo, no suma pérdidas del mes y se puede deshacer desde Limpieza

#### Scenario: Otro rol
- **WHEN** alguien que no es dueño ni admin abre la página o pide por la red
- **THEN** no ve datos y recibe 403
