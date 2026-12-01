## MODIFIED Requirements

### Requirement: Quién la ve
La sección SHALL verse para quienes ven Métricas (admin y dueño) y para la coordinación, y no
nombra a quién hizo cada llamada. La coordinación la ve sola: el Tablero, el detalle completo,
el detalle operativo y Embudos le siguen respondiendo 403 o redirigiendo, sin datos. El asesor
y el abogado no la ven.

#### Scenario: Coordinación o asesor
- **WHEN** una coordinadora o un asesor pide el Tablero por la red
- **THEN** recibe el mismo rechazo que hoy y ningún dato de llamadas

#### Scenario: Coordinación pide la sección sola
- **WHEN** una coordinadora pide la sección de llamadas de un período
- **THEN** recibe solo esa sección, sin datos de personas, inversión, costos ni facturación

#### Scenario: Asesor pide la sección sola
- **WHEN** un asesor pide la sección de llamadas
- **THEN** responde 403 sin datos

#### Scenario: Sin sesión o fechas inválidas
- **WHEN** se pide la sección sin sesión, o con un período inválido
- **THEN** responde 401, o 400 con "Fechas inválidas.", sin datos

## ADDED Requirements

### Requirement: Métricas de la coordinación
La coordinación SHALL ver "Métricas" en el menú (no "Embudos") y, en esa página, SOLO la
sección "Llamadas a las solicitudes" con un selector de período (este mes por defecto), con
los mismos números que el Tablero muestra para ese período. Quien no tiene Métricas ni es
coordinación y abre la página por su dirección MUST volver al Inicio.

#### Scenario: La coordinación abre Métricas
- **WHEN** Paula abre Métricas
- **THEN** ve la sección "Llamadas a las solicitudes" de este mes y ningún número de inversión, costo ni facturación

#### Scenario: Los mismos números
- **WHEN** el dueño y la coordinación miran el mismo período
- **THEN** la sección dice lo mismo para los dos

#### Scenario: Falla la lectura
- **WHEN** la lectura de las llamadas falla
- **THEN** la sección dice "No se pudo cargar" con "Reintentar"

#### Scenario: Asesor por la dirección
- **WHEN** un asesor abre /metrics escribiendo la dirección
- **THEN** vuelve al Inicio, y Métricas no está en su menú

#### Scenario: Admin y dueño sin cambios
- **WHEN** el admin o el dueño abren Métricas
- **THEN** ven el Tablero y las pestañas de siempre
