# Proposal

## Why

La coordinación (Paula) es la que llama a las solicitudes de tasación, pero hoy no puede ver
cómo le va: la sección "Llamadas a las solicitudes" vive en el Tablero de Métricas, que solo ven
el admin y el dueño (`metrics.view`), porque Métricas también muestra inversión, costos y
facturación. El dueño aprobó (2026-12-01) que la coordinación vea sus números de llamadas, y
solo esos.

## What Changes

- La coordinación ve "Métricas" en el menú. Para ella, la página muestra SOLO la sección
  "Llamadas a las solicitudes", con su selector de período. No ve el Tablero, el detalle
  completo, el detalle operativo, ni Embudos.
- Ruta nueva `GET /api/metrics/llamadas?desde&hasta`: la sección sola, para quien tiene
  `metrics.view` o es coordinación. Lee solo lo que la sección necesita (solicitudes y
  llamadas), nunca Meta, plata ni dólar.
- Los números son los mismos que ve el dueño en el Tablero para ese período: la misma función.
- Las rutas del Tablero y del panel siguen cerradas para la coordinación (403).

## Impact

`lib/auth/roles.ts` (sin cambios de permisos: se decide por rol en la ruta),
`lib/metrics/panel/servidor.ts` (exporta `cargarPersonas`), `lib/metrics/tablero/llamadas.ts`,
`app/api/metrics/llamadas/route.ts` (nueva), `app/(dashboard)/metrics/page.tsx`,
`components/metrics/llamadas/LlamadasCoordinacion.tsx` (nuevo),
`components/metrics/tablero/SeccionLlamadas.tsx` (número de sección opcional),
`lib/nav/sections.ts`. Sin migraciones.
