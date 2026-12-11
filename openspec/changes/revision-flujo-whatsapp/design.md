# Diseño

## D1. El contenido es un módulo puro
`lib/revisiones/flujo-whatsapp-tasaciones.ts` tiene todos los textos y mensajes de muestra como datos tipados. La página solo dibuja. Cada parte comentable tiene un `id` estable: es la clave del comentario en la base. Cambiar un id deja huérfanos sus comentarios, por eso solo se agregan ids nuevos (`agrupar` descarta los que ya no existen).

## D2. Autoguardado de a uno
`CajaComentario` espera 800 ms o guarda al salir del campo, como la nota de `/crm/revisar-solicitudes`, pero manda los guardados DE A UNO: con dos en viaje, la base se queda con el que llega último (que puede ser el viejo). Al volver un guardado, si la caja cambió (incluso si se volvió atrás), se manda lo de ahora. Al cerrar, recargar o salir de la página, lo pendiente sale con `fetch(..., { keepalive: true })`, y el navegador avisa antes de cerrar si queda algo sin guardar. El texto vacío también se guarda (así se borra).

Cada texto lleva una `version` que siempre crece (hora en ms de la pestaña, sin repetir). La base solo acepta una versión igual o más nueva que la que tiene (igual: el mismo texto mandado dos veces), así un guardado viejo que llega tarde no pisa uno nuevo. La pestaña recuerda lo último escrito en cada caja: al volver con "Atrás" se muestra eso y no el texto viejo de la página en memoria, salvo que la base tenga una versión más nueva. Si un guardado falla, se reintenta solo cada vez más espaciado.

## D3. Permisos
Puerta única en `app/api/revisiones/[revision]/comentarios/route.ts`: sesión → `puedeComentar` (dueno o admin activos) → revisión conocida (mapa sin prototipo) → `leerComentario` (ítem del catálogo, texto string, tope 3000 por ítem y 10000 el general). La página usa `requireRole('dueno','admin')`.

## D4. Migración `20261211000001_revision_comentarios.sql`
- Columnas: `revision`, `item` (CHECK 1–80 caracteres), `autor` → `profiles(id) ON DELETE SET NULL`, `texto` (CHECK ≤ 10000), `version` (bigint ≥ 0, la pone la caja), `creado_en`, `actualizado_en`.
- `UNIQUE (revision, item, autor)`: es el que permite el `upsert` con `onConflict`.
- Índice por `revision`.
- RLS activada y `REVOKE ALL` a `anon` y `authenticated`: solo service role, la ruta es la barrera (mismo patrón que `crm_revision`).
- Verificación: `scripts/apply-revision-comentarios-pg.ts` la corre dos veces en una transacción con ROLLBACK contra `mncsnastmcjdjxrehdep`, prueba el upsert y el tope, y con `--aplicar` la aplica y verifica RLS y permisos.

## D5. Texto seguro
Los mensajes de muestra usan `*negrita*` y `[[resaltado]]` (la frase que cambia entre marketing y utilidad). `lib/revisiones/texto.ts` los parte en segmentos y React escapa todo: nada de HTML crudo.

## Riesgos (pre-flight)
- Migración antes del deploy: la página lee la tabla al cargar; sin tabla, la página falla. Se aplica primero.
- Sin IA, sin cron, sin mensajes reales, sin campañas: no aplica nada de eso.
- La vista previa usa la base de producción: el QA crea comentarios en la revisión `flujo-whatsapp-tasaciones` con texto `[TEST` y los borra al terminar.
