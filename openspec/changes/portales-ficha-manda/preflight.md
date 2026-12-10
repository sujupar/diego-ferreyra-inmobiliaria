# Pre-Flight — portales-ficha-manda (v3)

La skill `anticipating-implementation-conflicts` viene de otro proyecto: FUB, Capacitor, WordPress, landings con
leads y el remoto `sujupar` no aplican (#6, #7, #8, #10, #11 SKIP).

## Dimensiones aplicables
- **[#1] Base:** dos migraciones aditivas. Columnas antes del deploy; reemplazo de la función del trigger
  (`AFTER UPDATE`, verificado en `pg_trigger`, activo) después, ahora `SECURITY DEFINER`.
- **[#2] Permisos:** la edición de ficha exige acceso a la propiedad y bloquea al abogado; los campos nuevos entran
  por la lista blanca de `editable-fields`. El worker usa service role.
- **[#3] pg_cron:** sin job nuevo; reusa `publish-listings` (jobid 9, cada minuto, 200 OK verificado 2026-12-10).
  El techo real de una función en Netlify se MIDE antes de fijar `TECHO_TICK_MS` (tarea 0.4).
- **[#4] APIs externas:** ML y Argenprop. Cupos ML: pack de 60 reutilizable, 26 libres (verificado).
- **[#5] Secretos:** ninguno nuevo. Ninguna variable nueva: el aislamiento de la QA va por el host del pedido y el parámetro `solo`.
- **[#9] Mensajes:** ninguno a clientes. Consultas: el mapa conserva el aviso viejo y hereda quién muestra.
- **[#12] Deploy:** autor `Sujupar <redstyle50@gmail.com>`, `gh pr merge --rebase`.
- **[#13] Aprobación:** escribe en avisos REALES de forma automática → aprobación del spec por el dueño; la puesta al
  día (estados y características) se aplica solo con su OK sobre una simulación.

## Riesgos
- 🔴 Trigger nuevo con worker viejo pierde envíos → orden columnas → código → trigger → puesta al día.
- 🔴 Reenvío sin fin o cambios perdidos → `ficha_version` (N1), con test de las tres situaciones.
- 🔴 Aviso duplicado al volver a publicar tras un corte → marca buscable y adopción (N2).
- 🟡 Primera edición de una característica alinea las ocho → simulación con diferencias campo por campo.
- 🟡 Doblas 248 y las demás no disponibles: solo cambian con la puesta al día aprobada.
- 🟢 ML `not_yet_active` → `esperar` y reintentar el próximo tick.
