# Revisión del flujo de WhatsApp para tasaciones

## Por qué
El flujo automático de WhatsApp para agendar tasaciones (cuando Paula no está) está diseñado pero todavía no se construye. Antes de construirlo, Diego tiene que revisarlo con calma y dejar sus comentarios. Hoy la propuesta vive en una página fuera de la plataforma, sin forma de comentar ni de guardar lo que opina.

## Qué cambia
- Página nueva `/revisiones/flujo-whatsapp-tasaciones` dentro de la plataforma, con la propuesta completa: la conversación paso a paso, 11 escenarios, la regla de seguimientos, las 6 plantillas de marketing con su respaldo de utilidad, las situaciones del guion, las reglas y lo decidido.
- Debajo de cada parte, una caja de comentario que se guarda sola (800 ms después de dejar de escribir y al salir del campo). Al final, un comentario general con más lugar y preguntas guía.
- Cada persona ve sus comentarios para editar y, debajo, los de los demás (solo lectura), con nombre y fecha.
- Tabla nueva `revision_comentarios` (un comentario por persona, por ítem y por revisión).

## Roles
- **dueno** y **admin**: ven la página y comentan.
- **coordinador**, **asesor**, **abogado**: no la ven (redirige al inicio) y la ruta responde 403.

## Qué queda afuera
- Construir el flujo de WhatsApp en sí (agente, plantillas en Meta, seguimientos): es otro change, después de la revisión.
- Enviar cualquier mensaje: esta página no manda WhatsApp, emails ni avisos.
- Agregarla al menú: se comparte por link.
- Respuestas en hilo a un comentario, adjuntos o menciones.
- Comentarios en tiempo real: los de otros se ven al recargar.
