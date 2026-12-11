## 1. Base
- [x] 1.1 Migración `20261211000001_revision_comentarios.sql` y `scripts/apply-revision-comentarios-pg.ts`
- [ ] 1.2 Correr el script con ROLLBACK y después con `--aplicar` contra mncsnastmcjdjxrehdep; verificar con SELECT

## 2. Lógica
- [x] 2.1 `lib/revisiones/flujo-whatsapp-tasaciones.ts` (contenido) y `lib/revisiones/comentarios.ts` con tests
- [x] 2.2 `lib/revisiones/texto.ts` con tests
- [x] 2.3 `lib/supabase/revision-comentarios.ts`

## 3. Ruta y pantalla
- [x] 3.1 `app/api/revisiones/[revision]/comentarios/route.ts` (PUT; la lectura la hace la página en el servidor) con tests de permisos y validación
- [x] 3.2 `CajaComentario` con test de autoguardado; `TelefonoWhatsapp`; `RevisionFlujoWhatsapp`
- [x] 3.3 Página `app/(dashboard)/revisiones/flujo-whatsapp-tasaciones/page.tsx`
- [x] 3.4 Sonda `scripts/revision-flujo.probe.tsx`

## 4. QA en la vista previa de Netlify
- [ ] 4.1 Escritorio (1280 px) y celular (390 px): carga, consola limpia, red sin 4xx/5xx
- [ ] 4.2 Escribir `[TEST` en un paso y en el general, recargar, verlo; verificar la fila con SELECT; borrarla
- [ ] 4.3 Cambiar el usuario de QA a asesor: redirige al inicio; volver a admin

## 5. Auditoría doble
- [x] 5.1 Auditor 1 revisa el change contra sus escenarios
- [ ] 5.2 Auditor 2 revisa el change y la auditoría del 1; repetir hasta cero hallazgos de peso; registrar en `auditoria.md`
