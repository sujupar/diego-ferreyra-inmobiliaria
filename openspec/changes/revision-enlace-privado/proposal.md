# Enlace privado para la revisión del flujo de WhatsApp

## Por qué
Julian pidió (2026-12-11) que Diego pueda abrir la revisión del flujo de WhatsApp sin iniciar
sesión: "La página no debe pedir registro". Eligió un enlace privado: quien lo tenga ve el flujo y
comenta.

## Qué cambia
- Nueva página pública `/revision/<token>` que muestra la misma revisión que
  `/revisiones/flujo-whatsapp-tasaciones`, con las mismas cajas de comentario y el autoguardado.
- Nueva ruta `PUT /api/public/revision/<token>/comentarios` para el autoguardado sin sesión.
- Lo que se escribe desde el enlace se guarda a nombre del dueño (perfil activo con rol `dueno`,
  el más antiguo). La página lo dice arriba: "Tus comentarios quedan guardados a nombre de …".
- La página con sesión no cambia.

## Fuera de alcance
- Más de un enlace o enlaces por persona. Se agregan con otra línea en `ENLACES`.
- Límite de pedidos por enlace: hay un solo enlace, de 256 bits, que se entrega a mano.
