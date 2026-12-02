# accesos Specification

## Purpose
TBD - created by archiving change huecos-accesos-y-reporte. Update Purpose after archive.

## Requirements

### Requirement: "Ver como" solo de un admin o dueño activo
Mirar la plataforma como otra persona SHALL requerir que quien mira sea admin o dueño y siga
activo. Si quien mira fue dado de baja, MUST tratarse como sin sesión aunque tenga guardada la
elección de "ver como". La persona mirada puede estar inactiva.

#### Scenario: Admin dado de baja
- **WHEN** un admin dado de baja que había elegido "ver como" a un asesor abre la plataforma
- **THEN** no entra, ni como el asesor ni como sí mismo

#### Scenario: Admin activo
- **WHEN** un admin activo eligió "ver como" a un asesor
- **THEN** ve la plataforma como ese asesor, como hoy

#### Scenario: Asesor con la elección guardada
- **WHEN** un asesor tiene guardada una elección de "ver como"
- **THEN** se ignora, entra como sí mismo y no ve la franja de "viendo como"

#### Scenario: Pantallas que preguntan el rol
- **WHEN** una pantalla pregunta quién mira y la persona fue dada de baja, con o sin "ver como"
- **THEN** recibe 401, no un rol

#### Scenario: Empezar a ver como
- **WHEN** un admin dado de baja intenta empezar a "ver como" a otra persona
- **THEN** recibe 403 y no queda guardada ninguna elección

### Requirement: Diagnósticos de conexiones solo para administración
Los diagnósticos de la conexión con Gemini y con Argenprop SHALL responder solo a quienes ven
"Herramientas" (admin y dueño). Sin sesión MUST responder 401 y a los demás roles 403, en JSON,
sin probar ninguna conexión.

#### Scenario: Asesor o coordinación
- **WHEN** un asesor o una coordinadora piden el diagnóstico de Gemini o de Argenprop
- **THEN** reciben 403 y no se prueba la conexión

#### Scenario: Dueño
- **WHEN** el dueño pide el diagnóstico de Argenprop
- **THEN** lo recibe como hoy
