# portales-republicacion-mensual

## Por qué
El dueño pidió (2026-12-10) que todo aviso activo se dé de baja y se vuelva a subir, exactamente igual, cuando cumple
30 días de publicado, todos los meses, sin que nadie haga nada. Un aviso republicado vuelve a aparecer como nuevo en
los portales. Hoy (2026-12-10) 9 de 16 avisos de MercadoLibre y 12 de 17 de Argenprop tienen más de 30 días.

Republicar no consume cupos de MercadoLibre: el plan es "Pack 60 plata", `quota_type: reusable` (60 simultáneos,
34 usados, 26 libres, consultado a la API el 2026-12-10). Al cerrar un aviso se libera su lugar.

## Qué cambia
- Cada aviso de MercadoLibre o Argenprop **publicado** (no pausado ni cerrado) de una propiedad **Disponible**, cuya
  última publicación tiene 30 días o más, se republica:
  - MercadoLibre: se cierra y se vuelve a publicar copiando el aviso VIVO (título, precio, atributos, fotos,
    descripción, video, ubicación, tipo de publicación). Id y enlace nuevos.
  - Argenprop: se elimina y se vuelve a publicar copiando el aviso VIVO, con el mismo código si quedó libre o el
    siguiente (`…r2`, `…r3`), como ya hace la plataforma.
- **Cuándo** (decisiones del dueño, "ok a las 5"): de madrugada, entre las 3:00 y las 6:00 (hora Argentina), de a una
  propiedad por vez y como mucho 5 propiedades por noche. Primero las más viejas. Así el primer mes se reparte en
  las primeras noches y después cada aviso cae en su día.
- Las consultas que lleguen por el aviso viejo o el nuevo siguen llegando al asesor de la propiedad.
- El informe quincenal suma las visitas de MercadoLibre del aviso viejo y del nuevo dentro del período.
- La ficha muestra en cada tarjeta de Difusión "Publicado el dd/mm · se renueva el dd/mm" y, si una republicación
  falló, el motivo y "Reintentar".
- Interruptor general (arranca APAGADO): se enciende después del QA, con una sola propiedad primero.

## Qué queda afuera
- Avisos pausados, cerrados, de propiedades reservadas/vendidas/dadas de baja, Zonaprop y los 17 avisos de ML subidos
  a mano por fuera de la plataforma.
- Conservar preguntas, visitas o posición del aviso viejo: el portal no lo permite (el dueño lo sabe y lo pidió así).
- Elegir días u horarios por propiedad.

## Quién lo ve y lo usa
- Nadie lo dispara: corre solo en el worker `publish-listings` (pg_cron, cada minuto, existente).
- Admin, dueño, coordinador y asesor con acceso ven la fecha de renovación y los fallos en la ficha. Abogado: no ve
  Difusión (sin cambios).
- El interruptor lo maneja Claude/admin por SQL en esta etapa (no hay pantalla).

## Depende de
`portales-ficha-manda` (estado comercial → avisos pausados/cerrados; reserva `reclamar_sync_listing` en el worker).
