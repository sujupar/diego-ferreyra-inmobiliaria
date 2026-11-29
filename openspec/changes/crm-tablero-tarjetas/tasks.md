# Tasks

Reglas: test primero en `lib/`; un commit por tarea como `Sujupar <redstyle50@gmail.com>`;
vitest acotado, `tsc`, `eslint`. Solo lectura de datos reales en el QA.

## 1. Preparación
- [x] 1.1 Inventario y propuesta (maqueta aprobada por el dueño)
- [x] 1.2 Specs y diseño; `openspec validate --strict`
- [x] 1.3 Auditoría independiente de los artefactos

## 2. Reglas
- [x] 2.1 `modo` y `trabado=viejo` en la dirección (D1) con tests; exportar los predicados de `agrupar`
- [x] 2.2 `lib/crm/cartera-tablero.ts` (D2) con tests

## 3. Pantalla
- [x] 3.1 `TarjetaProceso`, `TableroCartera`, `NumerosCartera` y el cambio en `CarteraCRM` (D3) con tests
- [x] 3.2 Tests existentes de la Lista (`CarteraCRM.test.tsx`, `cartera-url.test.ts`, sondas) con `modo: 'lista'` explícito

## 4. Verificación
- [x] 4.1 Suite, `tsc`, `eslint`
- [x] 4.2 Revisión de código independiente
- [ ] 4.3 QA en la vista previa como admin, coordinación y asesor a 390, 1024 y 1280 px (capturas)

## 5. Cierre
- [ ] 5.1 Merge, humo en producción, `CLAUDE.md`, archivar y avisar al dueño con dónde mirarlo
