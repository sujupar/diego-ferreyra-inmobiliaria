# Pre-Flight — portales-ficha-manda

La skill `anticipating-implementation-conflicts` viene de otro proyecto: FUB, Capacitor, WordPress, landings con
leads y el remoto `sujupar` no aplican acá (#6, #7, #8, #10, #11 SKIP).

## Dimensiones aplicables
- **[#1] Base:** dos migraciones aditivas. Columnas antes del deploy; reemplazo de la función del trigger después.
  El trigger es `AFTER UPDATE` (verificado en `pg_trigger`, activo) sobre `properties` y escribe `property_listings`
  (otra tabla): correcto según la regla del repo. Verificar en el script que sigue AFTER.
- **[#2] Permisos:** la edición de ficha ya exige acceso a la propiedad y bloquea al abogado; los campos nuevos
  entran por la lista blanca de `editable-fields`. El worker usa service role.
- **[#3] pg_cron:** sin job nuevo; reusa `publish-listings` (jobid 9, cada minuto, 200 OK verificado 2026-12-10).
- **[#4] APIs externas:** ML (`PUT /items`, pausar/cerrar) y Argenprop (`PUT /v1/avisos`, `estado/*`). Cupos ML:
  Pack 60 plata reutilizable, 26 libres (verificado). Sin costos por llamada conocidos.
- **[#5] Secretos:** ninguno nuevo.
- **[#9] Mensajes:** ninguno a clientes. Las consultas de un aviso republicado siguen ruteando (mapa).
- **[#12] Deploy:** autor `Sujupar <redstyle50@gmail.com>`, `gh pr merge --rebase`.
- **[#13] Aprobación:** escribe en avisos REALES de clientes de forma automática → aprobación explícita del dueño
  del spec antes de codear; QA solo con `[TEST`.
- **[#14] Números:** los únicos (cupos, cantidad de avisos) salen de la API y la base el 2026-12-10.

## Riesgos
- 🔴 Trigger nuevo con worker viejo pierde envíos → orden columnas → código → trigger.
- 🟡 El primer encendido manda a Doblas 248 a "Reservado" (es lo correcto; se avisa al dueño).
- 🟡 Carga inicial de aptos: 6 propiedades con valores distintos por portal → quedan "Sin definir" y a revisar.
- 🟢 ML `not_yet_active` → se delega en los flags existentes.
