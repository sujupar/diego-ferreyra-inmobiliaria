/**
 * Lo común a TODO camino que publica un aviso (asistentes de ML y Argenprop,
 * worker, republicación). Puro.
 */
import { estadoComercialEfectivo, commercialStatusDef } from '@/lib/properties/commercial-status'
import { fusionarMetadata } from './sincronizar-portal'
import { CLAVES_BORRADOR } from './borrador-texto'

/**
 * Freno: no se publica un aviso activo de una propiedad que no está disponible
 * (reservada, vendida, dada de baja, descartada). Devuelve el motivo, o null.
 */
export function bloqueoPorEstado(p: { commercial_status?: string | null; status?: string | null }): string | null {
  const efectivo = estadoComercialEfectivo({ commercialStatus: p.commercial_status, status: p.status })
  if (efectivo === 'disponible') return null
  return `La propiedad está ${commercialStatusDef(efectivo).label.toLowerCase()}: no se publica hasta que vuelva a estar disponible.`
}

/** Claves de un ciclo anterior que no deben sobrevivir a un aviso nuevo. */
const CLAVES_DEL_CICLO = [
  ...CLAVES_BORRADOR, 'publicacion',
  'pausado_por_estado', 'cerrado_por_estado', 'estado_fallido', 'ap_estado',
  'needs_update', 'cambios_ficha', 'intentos_actualizacion', 'actualizacion_fallida', 'update_in_progress',
  'needs_unpublish', 'unpublish_in_progress', 'needs_pause_after_active', 'needs_close_after_active',
  'picture_issues',
]

export interface DatosPublicacion {
  portal: 'mercadolibre' | 'argenprop'
  /** external_id que tenía el listing ANTES de publicar (null si nunca tuvo). */
  externalIdAnterior: string | null
  externalIdNuevo: string
  /** Tier realmente usado (ML degrada si no hay cupo). */
  listingTypeUsado?: string
  /** Argenprop. */
  codigo?: string
  avisoId?: number | null
}

/**
 * Metadata del listing tras publicar, sobre una lectura FRESCA. Conserva el
 * borrador del asistente (atributos, medios, tier) y anota el id anterior en
 * `ids_anteriores`: así las consultas y las métricas del aviso viejo siguen
 * atribuidas a la propiedad.
 *
 * `estado_objetivo` NO se toca: si la propiedad cambió de estado MIENTRAS se
 * publicaba, el trigger ya lo anotó y processEstados lo aplica sobre el aviso
 * recién creado (ej. se reservó durante la publicación → se pausa enseguida).
 */
export function metadataTrasPublicar(fresca: unknown, d: DatosPublicacion): Record<string, unknown> {
  const previa = (fresca && typeof fresca === 'object' ? fresca : {}) as Record<string, unknown>
  const anteriores = Array.isArray(previa.ids_anteriores) ? (previa.ids_anteriores as unknown[]).filter(x => typeof x === 'string') as string[] : []
  const ids = d.externalIdAnterior && d.externalIdAnterior !== d.externalIdNuevo && !anteriores.includes(d.externalIdAnterior)
    ? [...anteriores, d.externalIdAnterior] : anteriores
  const poner: Record<string, unknown> = {}
  if (ids.length > 0) poner.ids_anteriores = ids
  if (d.listingTypeUsado) poner.listing_type = d.listingTypeUsado
  if (d.portal === 'mercadolibre') poner.needs_picture_check = true
  if (d.portal === 'argenprop') {
    poner.codigo = d.codigo ?? d.externalIdNuevo
    poner.aviso_id = d.avisoId ?? null
    poner.ap_estado = 'publicado'
  }
  const quitar = CLAVES_DEL_CICLO.filter(k => !(k in poner))
  return fusionarMetadata(previa, { quitar, poner })
}
