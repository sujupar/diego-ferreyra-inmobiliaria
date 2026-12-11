# Tareas

## 1. Código
- [x] 1.1 `lib/revisiones/enlace-privado.ts` + pruebas (forma, token ajeno, hash como token)
- [x] 1.2 `leerDueno()` en `lib/supabase/revision-comentarios.ts`
- [x] 1.3 Página `/revision/[token]` + pruebas (404, sin dueño, a nombre de quién)
- [x] 1.4 `PUT /api/public/revision/[token]/comentarios` + pruebas
- [x] 1.5 `destino` en `CajaComentario` y `enlace` en `RevisionFlujoWhatsapp` + prueba
- [x] 1.6 `/revision/` público en `middleware.ts` + prueba; motivo de `/api/public/`

## 2. QA
- [x] 2.1 vitest, tsc y eslint de lo tocado
- [ ] 2.2 Verificar en producción que el enlace abre sin sesión y guarda

## 3. Auditoría doble
- [x] 3.1 Auditor adversarial hasta cero hallazgos de peso (registro en `auditoria.md`)
