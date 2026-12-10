# Tareas — portales-republicacion-mensual

## 1. Verificación previa
- [ ] 1.1 Sonda con un aviso `[TEST` en ML: cerrar + `POST /items/{id}/relist`; comparar título, atributos, fotos,
      descripción, video y ubicación. Decidir relist o copia; evidencia en `auditoria.md`
- [ ] 1.2 Sonda Argenprop con `[TEST`: eliminar + POST con el mismo código; anotar si queda libre o salta a `…r2`

## 2. Base de datos
- [ ] 2.1 `20261210000003_republicacion_config.sql` + script de aplicación con verificación (ANTES del deploy)

## 3. Lógica pura (TDD)
- [ ] 3.1 `estaEnVentana`, `elegirParaRepublicar` (elegibilidad, orden, tope por noche)
- [ ] 3.2 Máquina de pasos, reintentos y retomar tras corte
- [ ] 3.3 `copiaDeAvisoMl` / `copiaDeAvisoAp`
- [ ] 3.4 `idsDeMercadoLibreEnPeriodo`

## 4. Worker y consumidores
- [ ] 4.1 `processRepublicaciones` con `reclamar_sync_listing`
- [ ] 4.2 Mapa de consultas conserva el id viejo
- [ ] 4.3 Informe quincenal con visitas de viejo + nuevo
- [ ] 4.4 "Reintentar" resetea `republicacion.intentos`

## 5. Interfaz
- [ ] 5.1 Tarjetas de Difusión: "Publicado el · se renueva el" y fallo (390 y 1280 px)

## 6. QA en la vista previa
- [ ] 6.1 Propiedad `[TEST REPUBLICAR]` en los dos portales; config `dias` corto y ventana actual vía SQL; republicar,
      cortar a mitad (forzando un paso) y retomar; consulta de prueba al id viejo
- [ ] 6.2 Dejar el interruptor apagado; cerrar todo lo `[TEST`

## 7. Encendido en producción
- [ ] 7.1 Encender con `max_por_noche=1` una noche; verificar a la mañana el aviso nuevo, el viejo cerrado y el evento
- [ ] 7.2 Subir a 5

## 8. Auditoría doble
- [ ] 8.1 Auditor 1 contra los escenarios; auditor 2 sobre el change y la auditoría del 1; hasta cero hallazgos de
      peso; registro en `auditoria.md`
