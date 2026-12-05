# crm-revision

## Requirements

### Requirement: Revisión de solicitudes viejas
La coordinación, el dueño y el admin SHALL ver en `/crm/revisar-solicitudes` las solicitudes abiertas anteriores al registro de llamadas, con los datos de la persona, y decidir por cada una.

#### Scenario: Volver a llamar
- **WHEN** elige "Sigue interesada: la vuelvo a llamar" con una fecha
- **THEN** se crea una tarea de llamada para quien revisa con esa fecha y la nota como descripción

#### Scenario: Descartar
- **WHEN** elige "Descartar" con un motivo
- **THEN** el proceso se cierra con ese motivo, sin contar como pérdida del mes, y puede deshacerse desde la tarjeta

#### Scenario: Nota con autoguardado
- **WHEN** escribe en la nota y deja de escribir
- **THEN** la nota queda guardada y reaparece al volver a abrir el enlace

### Requirement: Resultado de tasaciones coordinadas
Cada asesor SHALL ver en `/crm/resultados-tasaciones` sus coordinadas con fecha pasada y cargar qué pasó; dueño y admin ven todas.

#### Scenario: Se hizo la visita
- **WHEN** el asesor elige "Se hizo la visita" y el cliente tiene nombre, teléfono y email
- **THEN** el proceso pasa a Realizada sin enviar emails

#### Scenario: Faltan datos del cliente
- **WHEN** elige avanzar y falta el email
- **THEN** se abre la ventana de completar datos y, al guardar, se aplica la decisión

#### Scenario: Asesor ajeno
- **WHEN** un asesor intenta decidir sobre un proceso de otro
- **THEN** recibe 403
