# Diseño

## D1. El contenido es un módulo puro
`lib/revisiones/flujo-whatsapp-tasaciones.ts` tiene todos los textos y mensajes de muestra como datos tipados. La página solo dibuja. Cada parte comentable tiene un `id` estable: es la clave del comentario en la base. Cambiar un id deja huérfanos sus comentarios, por eso solo se agregan ids nuevos (`agrupar` descarta los que ya no existen).

## D2. Autoguardado igual al de la revisión del CRM
`CajaComentario` usa el mismo criterio que la nota de `/crm/revisar-solicitudes`: espera 800 ms, guarda al salir del campo, no repite si no cambió, y una respuesta vieja no pisa un guardado más nuevo. El texto vacío también se guarda (así se borra).

## D3. Permisos
Puerta única en `app/api/revisiones/[revision]/comentarios/route.ts`: sesión → `puedeComentar` (dueno o admin activos) → revisión conocida (mapa sin prototipo) → `leerComentario` (ítem del catálogo, texto string, tope 3000 por ítem y 10000 el general). La página usa `requireRole('dueno','admin')`.

## D4. Migración `20261211000001_revision_comentarios.sql`
- Columnas: `revision`, `item` (CHECK 1–80 caracteres), `autor` → `profiles(id) ON DELETE SET NULL`, `texto` (CHECK ≤ 10000), `creado_en`, `actualizado_en`.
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
