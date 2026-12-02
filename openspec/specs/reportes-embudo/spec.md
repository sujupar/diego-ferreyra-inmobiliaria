# reportes-embudo Specification

## Purpose
TBD - created by archiving change reportes-envio-permiso. Update Purpose after archive.

## Requirements

### Requirement: Envío manual del reporte del embudo
El envío manual del reporte del embudo SHALL poder dispararlo solo quien ve Métricas (admin y
dueño). Sin sesión o con usuario inactivo MUST responder 401 y sin permiso 403, en JSON y sin
enviar nada. Las fechas opcionales MUST ser días que existen, en orden y de a lo sumo 400 días;
si no, responde 400 sin enviar. El envío automático programado no cambia.

#### Scenario: Coordinación o asesor
- **WHEN** una coordinadora, un asesor o el abogado piden enviar el reporte
- **THEN** reciben 403 con "No tenés permiso para enviar el reporte." y no sale ningún email

#### Scenario: Sin sesión
- **WHEN** se pide enviar el reporte sin sesión
- **THEN** responde 401 y no sale ningún email

#### Scenario: Fechas inválidas
- **WHEN** el dueño pide el reporte con `dateFrom` "ayer", con 2026-02-31, con la fecha final antes de la inicial, con solo la final o con un período de diez años
- **THEN** responde 400 y no sale ningún email

#### Scenario: Viendo como un asesor
- **WHEN** el admin, con "Ver como" un asesor, pide enviar el reporte
- **THEN** recibe 403 y no sale ningún email

#### Scenario: El dueño lo envía
- **WHEN** el dueño toca "Enviar reporte por email" en Métricas
- **THEN** el reporte sale a los destinatarios configurados, como hoy, y el botón dice a cuántos

### Requirement: Período del botón de envío en hora de Argentina
Los botones del envío manual SHALL calcular su período en hora de Argentina: "Último día" es
ayer; el semanal, los 7 días que terminan ayer; el mensual, los 30 días que terminan ayer.

#### Scenario: De noche
- **WHEN** el dueño toca "Último día" el martes 1 de diciembre a las 22:30 de Argentina (ya es miércoles en UTC)
- **THEN** se pide el reporte del lunes 30 de noviembre

#### Scenario: Semanal
- **WHEN** el dueño toca el semanal el martes 1 de diciembre
- **THEN** se pide del 24 al 30 de noviembre
