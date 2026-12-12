## MODIFIED Requirements

### Requirement: Página de revisión del flujo de WhatsApp
La plataforma SHALL mostrar en `/revisiones/flujo-whatsapp-tasaciones` (y en el enlace privado) la versión vigente de la propuesta, con una caja de comentario por cada parte, las dudas abiertas y un comentario general al final.

#### Scenario: El dueño abre la versión 2
- **WHEN** Diego abre la página
- **THEN** ve arriba "Versión 2, 12 de diciembre" y "Qué cambió con tus comentarios", después la conversación, los escenarios, los seguimientos, las plantillas (las quitadas, tachadas), las situaciones, las reglas, lo decidido, "Lo que queda por confirmar" y "Comentario general"

#### Scenario: Comentarios de la versión anterior
- **WHEN** Diego abre la versión 2 después de comentar la versión 1
- **THEN** cada comentario suyo sigue en la caja de la misma parte, incluidas las plantillas quitadas, y puede editarlo o borrarlo

## ADDED Requirements

### Requirement: Reglas del asistente en la propuesta
La propuesta SHALL mostrar un asistente que no ofrece horarios ni confirma visitas, que deja de conversar cuando Paula va a llamar y que hace 2 preguntas como máximo antes de coordinar.

#### Scenario: Coordinación
- **WHEN** la persona llega al momento de coordinar
- **THEN** el asistente pregunta qué día le queda mejor y la dirección, y avisa que Paula confirma por teléfono; ningún botón ni lista ofrece un horario de visita

#### Scenario: Honorarios
- **WHEN** la persona pregunta por honorarios
- **THEN** el asistente responde que Paula lo explica, sin botones para seguir coordinando, y a cualquier mensaje siguiente solo repite que Paula llama
