// DESACTIVADO: el worker de portales corre SOLO vía pg_cron → POST
// /api/cron/publish-listings, que exige el secreto del cron y decide el
// alcance por el host (en una vista previa no toca avisos reales).
//
// Este handler on-demand corría el worker COMPLETO sin pedir ningún secreto,
// y existe también en cada vista previa — que usa la base de producción. Se
// deja respondiendo sin hacer nada (y sin `config.schedule`) para que nadie
// pueda dispararlo desde afuera.
export default async () => {
  return new Response('Desactivado: el worker corre por /api/cron/publish-listings', { status: 410 })
}
