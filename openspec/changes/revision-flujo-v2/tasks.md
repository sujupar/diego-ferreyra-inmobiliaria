## 1. Contenido
- [x] 1.1 Reescribir `lib/revisiones/flujo-whatsapp-tasaciones.ts` (versión 2) conservando los ids
- [x] 1.2 Tests de reglas de contenido en `lib/revisiones/flujo-whatsapp-tasaciones.test.ts`

## 2. Página
- [x] 2.1 `RevisionFlujoWhatsapp`: "Qué cambió", plantillas quitadas, "Lo que queda por confirmar" con caja `pendientes`, rótulo de versión
- [x] 2.2 Sonda `scripts/revision-flujo.probe.tsx` con las secciones nuevas

## 3. Verificación
- [x] 3.1 vitest de revisiones, tsc y eslint
- [ ] 3.2 Vista previa de Netlify: la página carga en escritorio y celular
- [x] 3.3 Revisión adversarial y corrección de hallazgos
- [ ] 3.4 En producción, por el enlace privado: los comentarios de Diego siguen en sus cajas y la caja `pendientes` guarda
