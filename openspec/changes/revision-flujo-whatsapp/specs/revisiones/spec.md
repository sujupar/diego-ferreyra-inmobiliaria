## ADDED Requirements

### Requirement: Página de revisión del flujo de WhatsApp
La plataforma SHALL mostrar en `/revisiones/flujo-whatsapp-tasaciones` la propuesta completa del flujo, con una caja de comentario por cada parte y un comentario general al final.

#### Scenario: El dueño abre la página
- **WHEN** Diego (rol dueno) abre `/revisiones/flujo-whatsapp-tasaciones`
- **THEN** ve la conversación paso a paso, los escenarios, los seguimientos, las plantillas con su respaldo, las situaciones, las reglas y lo decidido, cada parte con su caja de comentario, y al final "Comentario general"

#### Scenario: Celular
- **WHEN** la página se abre en un celular de 390 px
- **THEN** cada parte se ve en una columna (texto, maqueta del WhatsApp y caja de comentario) sin scroll horizontal fuera de las tablas

### Requirement: Comentarios con autoguardado
Cada caja SHALL guardar sola lo que se escribe, sin botón.

#### Scenario: Escribir un comentario
- **WHEN** Diego escribe en la caja de un paso y deja de escribir
- **THEN** a los 800 ms aparece "Guardando…" y después "Guardado", y en `revision_comentarios` queda una fila con su id, ese ítem y ese texto

#### Scenario: Volver a la página
- **WHEN** Diego recarga la página
- **THEN** ve en cada caja lo que había escrito

#### Scenario: Ver los comentarios de otros
- **WHEN** Julian (admin) abre la página después de que Diego comentó
- **THEN** debajo de cada caja ve el comentario de Diego con su nombre y fecha, sin poder editarlo

#### Scenario: Falla la red
- **WHEN** el guardado falla
- **THEN** la caja dice "No se pudo guardar. Revisá tu conexión." y el texto sigue en la caja

### Requirement: Permisos
Solo dueno y admin activos SHALL ver la página y escribir comentarios.

#### Scenario: Un asesor intenta entrar
- **WHEN** un usuario con rol asesor, coordinador o abogado abre la página
- **THEN** se lo lleva al inicio, y un PUT a la ruta de comentarios responde 403 sin escribir en la base

#### Scenario: Acceso directo a la tabla
- **WHEN** alguien consulta `revision_comentarios` con la clave pública (anon o authenticated)
- **THEN** no tiene permisos: la tabla tiene RLS y ningún grant para esos roles
