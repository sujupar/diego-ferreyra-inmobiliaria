# Tareas — portales-republicacion-mensual

(Empieza cuando `portales-ficha-manda` está en producción.)

## 1. Sondas antes de codear (avisos `[TEST`)
- [ ] 1.1 ML: relist vs copia (descripción, fotos, atributos, video, ubicación), `seller_custom_field` y búsqueda por él
- [ ] 1.2 AP: eliminar + POST (código libre o `…r2`), fotos alojadas en Argenprop aceptadas, características/AptoCredito/video

## 2. Base de datos
- [ ] 2.1 `20261210000003_republicacion_config.sql` (con `solo_propiedades`) + script con verificación (ANTES del deploy)

## 3. Lógica pura (TDD)
- [ ] 3.1 `estaEnVentana`, `elegible` (todas las exclusiones), `elegirSiguiente` (por propiedad, tope por propiedades distintas)
- [ ] 3.2 Pasos, reintentos, retomar, estado fallido
- [ ] 3.3 `copiaDeAvisoMl` (con marca buscable) / `copiaDeAvisoAp`; AP acepta como nuevo solo `IdAviso` distinto del viejo
- [ ] 3.4 `idsDeMercadoLibreEnPeriodo`

## 4. Worker, rutas y consumidores
- [ ] 4.1 `processRepublicaciones` primero en el tick, con margen de tiempo para el tramo destructivo
- [ ] 4.2 `republicacion` como reserva larga: procesos la respetan; rutas manuales 409
- [ ] 4.3 Releer estado comercial antes de publicar el nuevo
- [ ] 4.4 `guardar`: ids, mapa en modo agregar, `ids_anteriores`, `fotos_esperadas`, evento
- [ ] 4.5 Informe quincenal con `idsDeMercadoLibreEnPeriodo`; `processPictureChecks` con `fotos_esperadas`
- [ ] 4.6 `portal-actualizacion` con `tipo: 'republicacion'`

## 5. Interfaz
- [ ] 5.1 "Publicado el · se renueva el" y fallo de renovación con Reintentar (390 y 1280 px)

## 6. QA en la vista previa (con `solo_propiedades = {[TEST REPUBLICAR]}`)
> **Regla del dueño (2026-12-10):** la `[TEST REPUBLICAR]` se crea y se publica en ML y AP desde la interfaz de la plataforma en el navegador; se verifica en cada portal que el aviso viejo quedó cerrado y el nuevo igual al anterior; al terminar se cierran/eliminan todos los avisos de prueba en ambos portales y se verifica.
- [ ] 6.1 Renovación completa en los dos portales; corte después del POST y retomar sin duplicar; reservar a mitad;
      editar a mitad; consulta al id viejo; informe que cruza la renovación
- [ ] 6.2 Dejar `activa=false`, `solo_propiedades=NULL`, ventana 3–6; cerrar todo lo `[TEST`

## 7. Encendido en producción
- [ ] 7.1 `activa=true` con `solo_propiedades = {una elegida por el dueño}` una noche; revisar a la mañana
- [ ] 7.2 `solo_propiedades = NULL`

## 8. Auditoría doble
- [ ] 8.1 Auditor 1 contra los escenarios; auditor 2 sobre el change y la auditoría del 1; hasta cero hallazgos de peso; `auditoria.md`
