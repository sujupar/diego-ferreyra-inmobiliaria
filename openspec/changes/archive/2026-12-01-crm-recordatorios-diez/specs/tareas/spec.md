## MODIFIED Requirements

### Requirement: Posponer y poner fecha
Posponer SHALL ofrecer "En 1 hora", "Mañana a las 10:00" (el día siguiente de calendario) y
"Elegir día y hora"; a una tarea sin fecha se le ofrece lo mismo como "Poner fecha". La
tarea queda con día y hora y deja de ser de todo el día. MUST rechazarse un momento ya
pasado. El aviso ofrece "Deshacer", que vuelve a la fecha anterior.

#### Scenario: En una hora
- **WHEN** a las 10:42 se pospone una tarea vencida con "En 1 hora"
- **THEN** queda para hoy 11:45 (la hora redondeada hacia arriba de a 5 minutos), en "Hoy", y el aviso dice "Pospuesta para hoy 11:45" con "Deshacer"

#### Scenario: Poner fecha a una sin fecha
- **WHEN** se elige "Mañana a las 10:00" en una tarea sin fecha
- **THEN** pasa a "Próximas" y el aviso dice "Queda para mañana 10:00"

#### Scenario: Momento pasado
- **WHEN** se elige hoy a una hora que ya pasó
- **THEN** se lee "Elegí un día y una hora que todavía no hayan pasado." y no cambia nada

#### Scenario: Deshacer después de otro cambio
- **WHEN** se pospone una tarea, otra persona la cambia y después se toca "Deshacer"
- **THEN** se lee "Esa tarea cambió mientras tanto: no se pudo deshacer." y queda el cambio de la otra persona

#### Scenario: Elegir día y hora
- **WHEN** se abre "Elegir día y hora"
- **THEN** la hora propuesta es 10:00, y se puede cambiar

### Requirement: Crear una tarea
Desde Pendientes, la ficha y las pantallas de proceso, propiedad y tasación SHALL abrirse el
mismo formulario "Nueva tarea". El título es obligatorio (hasta 120 caracteres). El día es
opcional: sin día queda en "Sin fecha". La fecha mínima y "hoy" MUST calcularse en hora de
Argentina. Coordinación, admin y dueño pueden asignarla a otro; los demás, solo a sí mismos.

#### Scenario: Tarea para hoy a la noche
- **WHEN** a las 22:00 de Argentina se crea una tarea para hoy a las 23:00
- **THEN** se guarda para hoy a las 23:00 y no se rechaza por "fecha pasada"

#### Scenario: Sin día
- **WHEN** se crea una tarea sin elegir día
- **THEN** se guarda sin fecha, queda en "Sin fecha" y el aviso dice "Tarea creada · queda en «Sin fecha»"

#### Scenario: Hora ya pasada
- **WHEN** se elige hoy a una hora que ya pasó
- **THEN** se lee un error y no se crea nada

#### Scenario: Asignar a otra persona sin permiso
- **WHEN** un asesor intenta por la API de la plataforma crear una tarea para otra persona
- **THEN** recibe 403 y no se crea nada

#### Scenario: Todo el día
- **WHEN** se elige un día sin hora
- **THEN** el formulario dice "Avisa en la campanita el jue 26 nov desde las 10:00."
