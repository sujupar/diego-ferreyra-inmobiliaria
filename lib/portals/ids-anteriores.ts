/**
 * `ids_anteriores` con el id viejo agregado (sin repetir). Lo usa TODO camino
 * que cambia el `external_id` de un listing: las consultas y métricas del
 * aviso viejo siguen atribuidas a la propiedad.
 */
export function idsAnterioresCon(meta: unknown, anterior: string | null | undefined, nuevo: string): string[] {
  const previa = (meta && typeof meta === 'object' ? meta : {}) as Record<string, unknown>
  const anteriores = Array.isArray(previa.ids_anteriores) ? (previa.ids_anteriores as unknown[]).filter(x => typeof x === 'string') as string[] : []
  return anterior && anterior !== nuevo && !anteriores.includes(anterior) ? [...anteriores, anterior] : anteriores
}
