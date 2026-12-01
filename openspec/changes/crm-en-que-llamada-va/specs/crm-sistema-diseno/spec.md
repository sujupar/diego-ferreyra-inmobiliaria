## MODIFIED Requirements

### Requirement: Fila de proceso
Toda lista de procesos o de personas del CRM SHALL usar la misma fila: avatar con iniciales,
nombre con un renglón secundario, un tercer renglón opcional para la tasación cercana, y las
columnas etapa, próximo paso, llamadas, último contacto, asesor y entró (cada vista usa las
suyas). Toda la fila SHALL ser un único enlace, sin botones adentro (con selección activa, un
único botón que la marca), y leerse como tabla cuando entran las columnas y como tarjeta si no.

#### Scenario: Una sola forma de fila
- **WHEN** se comparan las filas del CRM de la coordinación, del asesor, del dueño y de Contactos
- **THEN** usan la misma pieza, con el mismo orden de datos: persona, etapa (o proceso), próximo paso, llamadas (CRM de coordinación y dueño), último contacto, asesor y, en el CRM, cuándo entró

#### Scenario: Datos de la fila
- **WHEN** se mira una fila
- **THEN** cada dato tiene un texto principal y uno secundario más chico, y la fila termina en una flecha

#### Scenario: Fila en el celular
- **WHEN** se mira una fila a 390 px
- **THEN** se ve como tarjeta, con "Próximo paso", "Llamadas" (si corresponde), "Último contacto", "Asesor" y, en el CRM, "Entró" escritos a la izquierda de cada dato, sin texto cortado
