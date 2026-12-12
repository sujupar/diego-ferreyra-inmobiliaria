# Diseño

## Ids estables
Cada `id` es la clave de los comentarios en `revision_comentarios`. Todos los ids de la versión 1 se
conservan, incluso los de las plantillas quitadas (`plantilla-retomar`, `plantilla-24h`), que pasan a
`PLANTILLAS_QUITADAS` y se dibujan tachados con su caja. `plantilla-confirmar-visita` mantiene su id
aunque ahora es el video de Instagram de las 24 h: el comentario de Diego ("no reconfirma") queda al
lado del cambio que pidió. Solo se agrega un id nuevo: `pendientes`. No hace falta migración: la base
acepta cualquier ítem y la ruta valida contra `ITEMS_COMENTABLES`.

## Decisiones tomadas sin Diego (van como dudas en la página)
- Video dentro del chat vs. enlace medible: se mantiene el enlace hasta que Diego elija.
- Video de Instagram: se muestra como "por elegir".
- Situación F reescrita porque no se entendía "la misma información".
- Paula deja de mandar sus WhatsApp de seguimiento: Diego lo propuso; falta la fecha.
- Tercera franja de llamada 14 a 16 h: supuesto, a confirmar.

## Pruebas
`lib/revisiones/flujo-whatsapp-tasaciones.test.ts` fija las reglas de Diego: ids de la v1 presentes,
ningún botón ni lista con horario de visita, ningún texto que pre-agende o confirme, menú sin oferta ni
herencia, máximo 2 preguntas, honorarios sin botones para seguir, recordatorio sin video, plantillas
quitadas, bienvenida con su texto y respaldos de utilidad sin palabras de marketing.

## Auditoría (2026-12-12)
Revisión adversarial del commit e09b02b: técnica limpia (79/79, tsc, eslint, sonda, ningún id perdido).
Hallazgos de peso corregidos: las 24 h caían el lunes en vez del martes 15; la franja de 14 a 16 h se
prometía en el ejemplo aunque está en duda; los botones de la bienvenida ahora tienen propósito explicado;
"Qué cambió" ya no dice que la F es texto de Diego; el mensaje de 24 h ya no inventa "miles de
propietarios"; la caja `decidido` explica que ahí está la respuesta a las dudas de la versión 1.
Menores corregidos: frase de transición antes de "Perfecto"; recordatorio de 2 h en lo decidido; los 3
días cuadran entre plantilla, tabla y escenario (jueves 17) y sin botón que reabra la coordinación; el
escenario de 24 h pide la dirección; BAJA con el mismo texto en escenario y plantillas; nota de la fecha
en los respaldos; contraste del título tachado. Queda abierto (no bloquea la revisión): el video de
Instagram no puede ir como encabezado sin subirlo, se resuelve al construir el asistente.
