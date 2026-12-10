# Tareas — portales-ficha-manda

## 1. Base de datos (columnas)
- [ ] 1.1 `supabase/migrations/20261210000001_aptos_en_ficha.sql` (apto_credito, apto_profesional boolean NULL)
- [ ] 1.2 `scripts/apply-aptos-en-ficha-pg.ts`: aplica y verifica con SELECT; aplicar ANTES del deploy
- [ ] 1.3 Regenerar/ajustar `types/database.types` con las dos columnas

## 2. Lógica pura (TDD: test rojo → verde)
- [ ] 2.1 Extraer de los mappers una función compartida ficha→atributos (ML y AP) que usan publicar y actualizar
- [ ] 2.2 `cambios-ficha.ts`: campos titulo, descripcion, caracteristicas, apto_credito, apto_profesional
- [ ] 2.3 ML: atributos ocultos admitidos (`SUITABLE_FOR_MORTGAGE_LOAN`, `PROFESSIONAL_USE_ALLOWED`) en edición y alta
- [ ] 2.4 AP: AptoCredito solo en VENTA; APTO_PROFESIONAL solo DEPARTAMENTO/PH
- [ ] 2.5 Precedencia ficha > overrides del asistente para los datos que maneja la ficha
- [ ] 2.6 `estado-portal.ts`: `accionParaEstado` (tabla completa, idempotencia, not_yet_active, cambios seguidos)
- [ ] 2.7 `editable-fields.ts`: title (1–60) y aptos (Sí/No/Sin definir)

## 3. Worker y rutas
- [ ] 3.1 `processUpdates` con listings pausados + reserva `reclamar_sync_listing`
- [ ] 3.2 `processEstados` (pausar/cerrar/reactivar/republicar/estados AP, eventos `origen='estado'`, 3 intentos)
- [ ] 3.3 Volver a disponible desde cerrado → `pending` con su borrador; mapa de consultas conserva el viejo
- [ ] 3.4 Ruta de edición de ficha acepta title/aptos (permisos iguales; abogado 403)

## 4. Interfaz
- [ ] 4.1 "Modificar ficha": Título con contador y selectores de apto crédito/profesional (390 y 1280 px)
- [ ] 4.2 Visita Sección 08 → columnas al captar
- [ ] 4.3 Franja "Revisar" con `apto_en_conflicto`; tarjeta de Difusión "Actualizando el estado…"

## 5. Datos
- [ ] 5.1 Trigger `20261210000002_ficha_manda_trigger.sql` + script de aplicación con pruebas en SAVEPOINT (DESPUÉS del deploy)
- [ ] 5.2 `scripts/cargar-aptos-desde-portales.ts` (simulación y `--commit`)
- [ ] 5.3 Doblas 248: reservada hoy y publicada → al activar el trigger, verificar que queda pausada/"Reservado"

## 6. QA en la vista previa (escritorio y celular)
- [ ] 6.1 Propiedad `[TEST FICHA MANDA]` publicada en ML y AP; recorrer cada escenario del spec con evidencia
- [ ] 6.2 Abogado 403; consola y red limpias; borrar/cerrar todo lo `[TEST` al terminar

## 7. Auditoría doble
- [ ] 7.1 Auditor 1 revisa el change contra sus escenarios; auditor 2 revisa el change y la auditoría del 1; se repite
      hasta cero hallazgos de peso; registro en `auditoria.md`
