# Diseño

## D1. El token y dónde vive
32 bytes al azar en base64url (43 caracteres, 256 bits). El repositorio es público, así que en el
código va SOLO el SHA-256 del token (`lib/revisiones/enlace-privado.ts`, mapa `ENLACES`
hash → revisión). Se verifica primero la forma (regex, sin tocar nada) y después el hash con
`timingSafeEqual`. No hace falta variable de entorno nueva. Revocar = borrar la línea y publicar.

## D2. Rutas públicas
- Página: prefijo `/revision/` en `middleware.ts`, con barra final (así `/revisiones` sigue
  pidiendo sesión). `force-dynamic`, `noindex`, `referrer: no-referrer`.
- API: va bajo `/api/public/`, que ya es público en `API_PUBLICAS`; se amplió el `motivo`.
- Token que no es → 404 en la página y en la API, sin leer la base.

## D3. A nombre de quién
Sin sesión no hay autor. Se usa el dueño (`profiles` con `role = 'dueno'`, `is_active`, el más
antiguo por `created_at`). Si Diego también entra con su usuario, ve y edita el mismo comentario:
es la misma fila (UNIQUE revision, item, autor). Sin dueño activo → 404.

## D4. Reuso
`RevisionFlujoWhatsapp` recibe `enlace = { destino, comoQuien }` y `CajaComentario` recibe
`destino`. Sin eso, todo funciona como antes (ruta con sesión).

## Riesgos
- Quien tenga el enlace escribe a nombre del dueño. Es lo que se eligió; el enlace se entrega a mano.
- El token queda en el historial del navegador de quien lo abra y en los registros del hosting.
