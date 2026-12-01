## ADDED Requirements

### Requirement: Envío manual del reporte del embudo
El envío manual del reporte del embudo SHALL poder dispararlo solo quien ve Métricas (admin y
dueño). Sin sesión MUST responder 401 y sin permiso 403, en JSON y sin enviar nada. Las fechas
opcionales MUST tener la forma AAAA-MM-DD y la primera no puede ser posterior a la segunda; si
no, responde 400 sin enviar. El envío automático programado no cambia.

#### Scenario: Coordinación o asesor
- **WHEN** una coordinadora, un asesor o el abogado piden enviar el reporte
- **THEN** reciben 403 con "No tenés permiso para ver las métricas del negocio." y no sale ningún email

#### Scenario: Sin sesión
- **WHEN** se pide enviar el reporte sin sesión
- **THEN** responde 401 y no sale ningún email

#### Scenario: Fechas inválidas
- **WHEN** el dueño pide el reporte con `dateFrom` "ayer" o con la fecha final antes de la inicial
- **THEN** responde 400 y no sale ningún email

#### Scenario: El dueño lo envía
- **WHEN** el dueño toca "Enviar reporte por email" en Métricas
- **THEN** el reporte sale a los destinatarios configurados, como hoy
