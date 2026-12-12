## MODIFIED Requirements

### Requirement: Reglas del asistente en la propuesta
La propuesta SHALL mostrar un asistente que no nombra días ni horarios (tampoco los de Diego) ni confirma visitas, que deja de conversar cuando Paula va a llamar, que hace 2 preguntas como máximo antes de coordinar y que manda video solo en la bienvenida y en el mensaje de las 24 h.

#### Scenario: Coordinación
- **WHEN** la persona llega al momento de coordinar
- **THEN** el asistente pregunta cuándo le gustaría que Diego vaya y la dirección, y avisa que Paula revisa la agenda de Diego y llama para confirmarlo; ningún mensaje al cliente nombra un día de la semana ni el horario de Diego

#### Scenario: Honorarios
- **WHEN** la persona pregunta por honorarios
- **THEN** el asistente responde que Paula lo explica, sin botones para seguir coordinando, y a cualquier mensaje siguiente solo repite que Paula llama

#### Scenario: Videos en los seguimientos
- **WHEN** salen los seguimientos automáticos
- **THEN** solo el de las 24 h lleva video (de Instagram, distinto al de bienvenida); el de 2 h, el de 3 días y el recordatorio van sin video, y cada uno tiene un texto distinto
