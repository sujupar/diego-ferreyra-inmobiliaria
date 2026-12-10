# Pre-Flight — portales-republicacion-mensual

FUB, Capacitor, WordPress, landings y el remoto `sujupar` no aplican (#6, #7, #8, #10, #11 SKIP).

- **[#1] Base:** una tabla nueva de una fila con RLS; nada destructivo.
- **[#2] Permisos:** solo lectura para operaciones; escritura solo service_role.
- **[#3] pg_cron:** sin job nuevo (reusa `publish-listings`, cada minuto). La ventana horaria se evalúa en código,
  en hora Argentina.
- **[#4] APIs:** ML y Argenprop, ≤ 8 llamadas por tick. Cupos ML reutilizables (verificado). No conozco límites de
  ritmo publicados de Argenprop: 5 propiedades por noche, una por minuto, es muy por debajo de lo que la plataforma
  ya hace al publicar.
- **[#9] Mensajes:** ninguno a clientes. Consultas al aviso viejo siguen ruteando.
- **[#13] Aprobación:** cierra y vuelve a publicar avisos REALES de forma automática → aprobación explícita del
  spec; interruptor apagado hasta el QA; encendido gradual (1 → 5).
- **[#14] Números:** los avisos vencidos (9 ML, 12 AP) y los cupos salen de la base y la API el 2026-12-10.

## Riesgos
- 🔴 Duplicado tras un corte → buscar el nuevo antes de crear; probado en QA forzando el corte.
- 🟡 Pérdida de visitas en el informe → suma de ids anteriores.
- 🟡 relist de ML podría no copiar todo en inmuebles → sonda previa con `[TEST`, plan B copia del vivo.
- 🟢 Hueco de segundos sin aviso, de madrugada.
