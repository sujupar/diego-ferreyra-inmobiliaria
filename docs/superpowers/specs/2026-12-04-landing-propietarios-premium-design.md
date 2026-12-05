# Landing de propietarios de propiedades grandes (`/tasacion-propietarios`)

Fecha: 2026-12-04 · Pedido por Julián (aprobación completa del plan, salvo carruseles).

## Problema y resultado

- **Problema:** el ticket del embudo de tasación es bajo (26 tasaciones del embudo en 2026, mediana
  USD 151.000) y hoy no se puede medir el valor de una solicitud cuando entra, porque el formulario de la
  landing B no pregunta ni barrio ni tamaño (desde el 15/8 entran como "Solicitud de tasación — nombre").
- **Resultado:** una landing propia para la campaña nueva de $5.000/día dirigida a zonas de valor alto,
  con el filtro escrito ("3 ambientes o más") y un formulario que guarda **barrio y ambientes** en el deal.

## Lo que se sabe (base de las decisiones)

- El ticket lo define sobre todo el **tamaño**: en Belgrano, 38 m² se tasaron en USD 75.000 y 92 m² en
  USD 376.000. Todas las tasaciones de USD 245.000 o más tenían 80–214 m².
- No hay ningún caso de venta de valor alto con cifras verificadas en la base. Se usa el caso real de
  16.606 (confirmado por Diego). **No se escala ni se inventa un caso más grande.**
- El video es el animado de la B (3:16, el de mejor retención). Rehacerlo con otras cifras requiere un
  audio nuevo de Diego: queda afuera.

## Qué ve el usuario

- Ruta pública `/tasacion-propietarios` (no indexada). Misma estructura que la B: copete, titular, bajada,
  caso 16.606, video, filtro, botón, testimonios, cierre.
- Cambian: copete ("Para propietarios de 3 ambientes o más en CABA y Zona Norte"), bajada (cuanto más vale
  la propiedad, más plata se juega) y filtro (3 ambientes o más).
- El formulario suma dos listas obligatorias: **"¿Dónde está la propiedad?"** y **"¿Cuántos ambientes
  tiene?"**. Una propiedad chica igual entra: el filtro es del mensaje, no del formulario.

## Qué pasa por detrás

- Mismo `POST /api/funnel/submit`, mismo `CompleteRegistration` (Píxel + CAPI), misma página de gracias.
- Campos nuevos opcionales en el esquema: `neighborhood` (texto ≤100) y `rooms` (entero 1–20; cualquier
  otra cosa → null), y `landingKey: 'propietarios'`. Ninguno puede voltear un registro.
- El deal guarda `neighborhood` y `rooms` en sus columnas (ya existen, sin migración) y una línea en
  `notes` que dice que llegó por esta landing. La dirección sigue siendo el placeholder (no se pisa).
- Video con clave propia `hero-tasacion-propietarios` (otra página, datos separados).

## Afuera

- Mapa de calor de esta página (el visor asume A/B en tasación).
- Video con cifras nuevas (necesita audio de Diego).
- Cambios en la landing B o en `/tasacion-directa`.

## Criterios de aceptación

1. `/tasacion-propietarios` abre sin login en la vista previa y en producción.
2. El formulario no envía si faltan barrio o ambientes, y lo dice.
3. Un envío crea un deal `origin='embudo'`, `stage='request'` con `neighborhood` y `rooms` cargados y la
   nota de la landing.
4. El registro dispara `CompleteRegistration`.
5. `/tasacion-directa` sigue igual (pruebas existentes en verde).

## Riesgos

- Campaña que gasta plata: la campaña se crea recién con la página desplegada y verificada.
- Productor/consumidor: `trackKey` nueva va al catálogo `video-keys.ts` (la prueba lo vigila).
- Middleware: la ruta nueva tiene que estar en `publicFunnelPaths`, si no redirige a /login.
