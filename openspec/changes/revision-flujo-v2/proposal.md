# Versión 2 del flujo de WhatsApp para tasaciones

## Por qué
Diego revisó la propuesta (versión 1) y dejó comentarios en cada parte el 12 de diciembre de 2026.
Su comentario general: "Es interesante, solo hay que probarlo y medirlo". Julian pidió actualizar la
propuesta y la página con esos cambios ("Actualizar", 2026-12-12).

## Qué cambia (contenido de `lib/revisiones/flujo-whatsapp-tasaciones.ts`)
- El asistente no ofrece horarios ni confirma visitas. Pregunta qué día le queda mejor y la
  dirección; Paula confirma por teléfono con la agenda de Diego. Se elimina la "visita pre-agendada".
- Menos videos y mensajes: a las 24 h sale un solo mensaje con un video de Instagram (distinto al de
  bienvenida). Se quitan las plantillas "Retomar la coordinación" y "Seguimiento a las 24 horas"; el
  recordatorio del día antes no lleva video ni pide confirmar.
- Si preguntan por honorarios, la conversación termina. Cuando Paula va a llamar, el asistente deja
  de conversar y solo repite que ella llama.
- Menú de descubrimiento sin "Me hicieron una oferta" ni "Es una herencia"; calificación con "Perfecto,
  vamos a coordinar. Antes te pregunto…" y 2 preguntas como máximo.
- Textos de Diego: bienvenida, aporte de valor, situaciones A, B, E, F, fuera de zona, audio con oferta, BAJA.
- Reglas: visitas de lunes a sábado de 9 a 18 h con excepciones; cada seguimiento registrado para medirlo.
- Tercera franja (14 a 16 h) para quien prefiere que lo llamen.

## Qué cambia en la página
- Sección nueva "Qué cambió con tus comentarios" arriba, con enlaces a cada parte.
- Las plantillas quitadas se muestran tachadas con su motivo y su caja (ahí está el comentario de Diego).
- Sección nueva "Lo que queda por confirmar" con 5 dudas y una caja nueva (`pendientes`).
- Rótulo "Versión 2, 12 de diciembre".

## Fuera de alcance
- Construir el asistente real, mandar mensajes o crear plantillas en Meta: esto sigue siendo una propuesta.
- Borrar comentarios de la versión 1: siguen en sus cajas y Diego decide si los cambia.
