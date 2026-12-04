# crm-limpieza Specification

## Purpose
TBD - created by archiving change crm-limpieza. Update Purpose after archive.

## Requirements

### Requirement: Limpieza de procesos quietos
El sistema SHALL mostrar a dueño y admin los procesos abiertos sin movimiento hace más de 30
días, separados en "Vinieron de GHL", "Copias" y "Frenados de verdad".

#### Scenario: Otro rol
- **WHEN** una coordinadora, un asesor o un abogado abre `/crm/limpieza` o pide una acción por la red
- **THEN** no ve ningún dato, la red responde 403 y no cambia nada

#### Scenario: Con algo a futuro
- **WHEN** el proceso tiene una tasación o una tarea pendiente a futuro, o la persona tiene una tarea a futuro, una nota o un WhatsApp recibido en los últimos 30 días
- **THEN** no aparece

### Requirement: Nada dudoso se elige en bloque
"Elegir todos" MUST NOT incluir un importado con tasación hecha o contactos registrados, ni una copia con otra dirección o cuyo otro proceso está descartado.

#### Scenario: Importado con tasación
- **WHEN** se tocan "Elegir" todos en "Vinieron de GHL"
- **THEN** los que tienen tasación quedan sin elegir y se pueden elegir a mano

### Requirement: Acciones de a muchos
El dueño SHALL poder descartar con motivo, cerrar copias, marcar "no es copia", asignar asesor y marcar revisado.

#### Scenario: Descartar
- **WHEN** descarta varios con un motivo
- **THEN** pasan a Descartado con su autor, sus tareas pendientes se cierran, la ficha guarda el motivo, no sale ningún email y no suman a las pérdidas del mes

#### Scenario: Cerrar una copia
- **WHEN** cierra una copia como repetida
- **THEN** la copia se descarta, y su mensaje y su campaña (si faltaba) quedan en el otro proceso

#### Scenario: Alguien lo movió en el medio
- **WHEN** un proceso cambió desde que se abrió la pantalla
- **THEN** ese proceso no se toca y se avisa cuántos quedaron afuera

#### Scenario: Asignar
- **WHEN** asigna un asesor activo, con tarea
- **THEN** los que no tenían asesor quedan a su nombre con "Retomar el contacto" para mañana, y los que ya tenían no cambian

### Requirement: Deshacer una tanda
El sistema SHALL deshacer una tanda sin límite de tiempo, salvo los procesos que alguien tocó después.

#### Scenario: Deshacer un descarte
- **WHEN** deshace una tanda
- **THEN** cada proceso vuelve a su etapa con sus fechas, tareas y notas de antes, y vuelve a aparecer en Limpieza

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

### Requirement: Descartar desde Completar clientes
La página de tasaciones sin cliente SHALL ofrecer "Descartar" con un motivo.

#### Scenario: Ya la vendió
- **WHEN** Diego elige "Descartar" y el motivo "Ya la vendió o la tasó con otro"
- **THEN** el proceso se descarta con ese motivo, no suma pérdidas del mes y se puede deshacer desde Limpieza
