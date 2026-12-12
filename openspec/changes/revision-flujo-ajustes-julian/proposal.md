# Ajustes de Julian a la versión 2 del flujo de WhatsApp

## Por qué
Julian revisó la versión 2 antes de pasársela a Diego (2026-12-12) y pidió:
- Que el asistente no nombre días ni horarios al coordinar la visita. La versión 2 decía
  "Diego visita de lunes a sábado, de 9 a 18 h", y Diego había pedido no dar días ni horarios porque
  su agenda es complicada.
- Que el video no vaya en todos los mensajes, sobre todo en los seguimientos, y que los seguimientos
  no se sientan repetidos.
- Aplicar de forma más literal los comentarios de Diego.

## Qué cambia (contenido de `lib/revisiones/flujo-whatsapp-tasaciones.ts`)
- La pregunta de coordinación pasa a ser "¿Cuándo te gustaría que Diego vaya a ver la propiedad?".
  El cierre y las respuestas del asistente dicen que Paula revisa la agenda de Diego y llama, sin
  nombrar un día (antes decían "el lunes por la mañana"). El horario de Diego queda como regla
  interna para Paula.
- Video solo en la bienvenida y en el mensaje de las 24 h (video de Instagram). El último seguimiento
  (3 días) va sin video y con el botón "Prefiero que me llamen" en lugar de "Ver el video".
- El mensaje de las 24 h tiene un texto distinto al de la bienvenida (ya no repite "Mientras tanto").
- Regla nueva "Cuándo va un video".
- Situaciones A, B y E con el texto de Diego casi literal.

## Qué cambia en la página
- Solo textos: "Qué cambió", el paso 6 del recorrido y las intros. Ningún id cambia, así que los
  comentarios de Diego siguen en sus cajas. La página sigue rotulada "Versión 2", porque Diego todavía
  no la vio.

## Fuera de alcance
- Las franjas para que Paula llame (10 a 12, 12 a 14, 14 a 16 h) se mantienen: Diego pidió otra franja.
  La de 14 a 16 h sigue como duda.
- Construir el asistente real o mandar mensajes.
