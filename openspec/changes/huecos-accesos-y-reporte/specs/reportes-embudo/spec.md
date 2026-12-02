## ADDED Requirements

### Requirement: Período del botón de envío en hora de Argentina
Los botones del envío manual SHALL calcular su período en hora de Argentina: "Último día" es
ayer; el semanal, los 7 días que terminan ayer; el mensual, los 30 días que terminan ayer.

#### Scenario: De noche
- **WHEN** el dueño toca "Último día" el martes 1 de diciembre a las 22:30 de Argentina (ya es miércoles en UTC)
- **THEN** se pide el reporte del lunes 30 de noviembre

#### Scenario: Semanal
- **WHEN** el dueño toca el semanal el martes 1 de diciembre
- **THEN** se pide del 24 al 30 de noviembre
