/**
 * Qué hacer en cada portal cuando cambia el estado comercial de la propiedad.
 * Puro: decide; el worker (processEstados) ejecuta y escribe.
 *
 * Tabla (spec "El estado comercial llega a los portales", design §7):
 *   ML  reservada                         → pausar
 *   ML  vendida / dada de baja / descartada → cerrar (libera el cupo del pack)
 *   ML  disponible: pausado por estado → reactivar; cerrado por estado → republicar
 *   AP  reservada → Reservado · vendida → Vendido (venta) / Alquilado (alquiler)
 *   AP  dada de baja / descartada → Suspendido · disponible → Publicado
 *
 * Solo se reactiva lo que la plataforma ocultó POR ESTADO (marcas
 * `pausado_por_estado` / `cerrado_por_estado`): una pausa manual se respeta.
 */
import type { CommercialStatus } from '@/lib/properties/commercial-status'

export type EstadoAp = 'publicado' | 'reservado' | 'vendido' | 'alquilado' | 'suspendido'

export interface MarcasEstado { pausado_por_estado?: boolean; cerrado_por_estado?: boolean }

export interface EntradaEstado {
  portal: 'mercadolibre' | 'argenprop'
  objetivo: CommercialStatus
  operacion: string | null
  /** `property_listings.status`. */
  listingStatus: string
  marcas: MarcasEstado
  /**
   * Estado vivo en el portal. ML: `item.status` (active, paused, closed,
   * not_yet_active, under_review, inactive). AP: `EstadoPublicacion` en
   * mayúsculas (VIGENTE, RESERVADO, VENDIDO, ALQUILADO, SUSPENDIDO, ELIMINADO).
   * null si no se leyó (listing sin aviso).
   */
  vivo: string | null
}

export type AccionEstado =
  | { tipo: 'nada' }
  | { tipo: 'esperar' }
  | { tipo: 'pausar' }
  | { tipo: 'cerrar' }
  /** `llamar: false` = el aviso ya está activo, solo hay que limpiar la marca. */
  | { tipo: 'reactivar'; llamar: boolean }
  | { tipo: 'republicar' }
  | { tipo: 'ap_estado'; estado: EstadoAp }

const CON_AVISO = new Set(['published', 'paused', 'closed'])

export function estadoApObjetivo(objetivo: CommercialStatus, operacion: string | null): EstadoAp {
  switch (objetivo) {
    case 'disponible': return 'publicado'
    case 'reservada': return 'reservado'
    case 'vendida': return (operacion ?? 'venta').trim().toLowerCase() === 'venta' ? 'vendido' : 'alquilado'
    default: return 'suspendido' // dada_de_baja, descartada
  }
}

export function decidirAccionEstado(e: EntradaEstado): AccionEstado {
  // Sin aviso en el portal (fallido, borrador) o publicándose: el alta relee el
  // estado justo antes de publicar, así que acá no hay nada que hacer.
  if (!CON_AVISO.has(e.listingStatus)) return { tipo: 'nada' }
  return e.portal === 'mercadolibre' ? decidirMl(e) : decidirAp(e)
}

function decidirMl(e: EntradaEstado): AccionEstado {
  const vivo = (e.vivo ?? '').toLowerCase()
  const cerrado = vivo === 'closed' || e.listingStatus === 'closed'
  if (e.objetivo === 'disponible') {
    if (cerrado) return e.marcas.cerrado_por_estado ? { tipo: 'republicar' } : { tipo: 'nada' }
    if (!e.marcas.pausado_por_estado) return { tipo: 'nada' }
    if (vivo === 'not_yet_active') return { tipo: 'esperar' }
    return { tipo: 'reactivar', llamar: vivo !== 'active' }
  }
  if (cerrado) return { tipo: 'nada' }
  // ML no deja pausar ni cerrar un aviso que todavía está revisando: se reintenta.
  if (vivo === 'not_yet_active') return { tipo: 'esperar' }
  if (e.objetivo === 'reservada') {
    // Ya pausado (por estado, o a mano: la pausa manual no se marca).
    return vivo === 'paused' ? { tipo: 'nada' } : { tipo: 'pausar' }
  }
  return { tipo: 'cerrar' } // vendida, dada_de_baja, descartada
}

function decidirAp(e: EntradaEstado): AccionEstado {
  const vivo = (e.vivo ?? '').toUpperCase()
  const eliminado = vivo === 'ELIMINADO' || e.listingStatus === 'closed'
  if (eliminado) {
    return e.objetivo === 'disponible' && e.marcas.cerrado_por_estado ? { tipo: 'republicar' } : { tipo: 'nada' }
  }
  const objetivo = estadoApObjetivo(e.objetivo, e.operacion)
  const oculto = vivo !== 'VIGENTE'
  // Oculto y sin marca = lo ocultó una persona en el portal: se respeta.
  if (oculto && !e.marcas.pausado_por_estado) return { tipo: 'nada' }
  if (objetivo === 'publicado') {
    if (!e.marcas.pausado_por_estado) return { tipo: 'nada' }
    return oculto ? { tipo: 'ap_estado', estado: 'publicado' } : { tipo: 'reactivar', llamar: false }
  }
  if (vivo === objetivo.toUpperCase()) return { tipo: 'nada' }
  return { tipo: 'ap_estado', estado: objetivo }
}
