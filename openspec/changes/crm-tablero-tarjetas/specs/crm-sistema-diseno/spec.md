# Spec Delta

## MODIFIED Requirements

### Requirement: Barra de etapas
La cantidad de procesos por etapa SHALL mostrarse como una barra chica y secundaria: botones
de texto con el nombre de la etapa y su número, sin fondos de color ni tarjetas, agrupados
bajo una base escrita ("Por etapa", "Embudo de tasación", "Fuera del embudo"). La etapa
elegida SHALL marcarse con un borde y `aria-pressed`, no solo con color. En el modo Tablero del
CRM la barra no se muestra: cada columna lleva su nombre y su número (crm-tablero-tarjetas).

#### Scenario: Ninguna etapa pesa más que otra
- **WHEN** se mira la barra con "Descartado 472" y "Coordinada 15"
- **THEN** las dos tienen el mismo tamaño y el mismo color de texto, y ninguna tiene fondo de color
