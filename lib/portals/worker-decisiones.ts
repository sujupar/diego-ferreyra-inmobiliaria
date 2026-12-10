/**
 * Decisiones puras del worker de portales (processEstados, processPublishes y
 * el alcance del tick). El worker lee, llama a los portales y escribe; acá se
 * decide QUÉ escribir, para poder probarlo sin red ni base.
 */
import type { AccionEstado } from './estado-portal'
import type { CommercialStatus } from '@/lib/properties/commercial-status'
import { fusionarMetadata } from './sincronizar-portal'

// ─── Estados ──────────────────────────────────────────────────────────────

/** Intentos de aplicar un estado antes de rendirse y mostrarlo en la ficha. */
export const MAX_INTENTOS_ESTADO = 3

/** Marcas que dejó un "pausar/cerrar cuando ML lo active" y que contradicen el objetivo nuevo. */
export function marcasOpuestas(objetivo: CommercialStatus): string[] {
  if (objetivo === 'reservada') return ['needs_close_after_active']
  if (objetivo === 'disponible') return ['needs_pause_after_active', 'needs_close_after_active']
  return ['needs_pause_after_active'] // vendida, dada de baja, descartada → se cierra
}

export interface CambioPorEstado {
  /** Nuevo `property_listings.status`, si cambia. */
  status?: 'published' | 'paused' | 'closed' | 'pending'
  poner: Record<string, unknown>
  quitar: string[]
  /** Republicar: además vuelve a la cola de alta. */
  aLaCola?: boolean
}

/** Claves que no sobreviven a una republicación (el alta empieza limpia). */
const CLAVES_AL_REPUBLICAR = [
  'pausado_por_estado', 'cerrado_por_estado', 'publicacion', 'ap_estado',
  'needs_update', 'cambios_ficha', 'intentos_actualizacion', 'actualizacion_fallida', 'update_in_progress',
  'needs_unpublish', 'unpublish_in_progress', 'needs_pause_after_active', 'needs_close_after_active',
  'picture_issues', 'needs_picture_check',
]

/**
 * Qué se escribe en el listing cuando la acción de estado SALIÓ BIEN. `null`
 * para `nada`/`esperar` (no se ejecutó nada en el portal).
 */
export function cambioPorAccion(
  accion: AccionEstado,
  portal: 'mercadolibre' | 'argenprop',
  objetivo: CommercialStatus,
): CambioPorEstado | null {
  const opuestas = marcasOpuestas(objetivo)
  switch (accion.tipo) {
    case 'nada':
    case 'esperar':
      return null
    case 'pausar':
      return { status: 'paused', poner: { pausado_por_estado: true }, quitar: opuestas }
    case 'cerrar':
      return { status: 'closed', poner: { cerrado_por_estado: true }, quitar: ['pausado_por_estado', ...opuestas] }
    case 'reactivar':
      return {
        status: 'published',
        poner: portal === 'argenprop' ? { ap_estado: 'publicado' } : {},
        quitar: ['pausado_por_estado', 'cerrado_por_estado', ...opuestas],
      }
    case 'republicar':
      return { status: 'pending', poner: {}, quitar: CLAVES_AL_REPUBLICAR, aLaCola: true }
    case 'ap_estado': {
      const publicado = accion.estado === 'publicado'
      return publicado
        ? { status: 'published', poner: { ap_estado: 'publicado' }, quitar: ['pausado_por_estado', 'cerrado_por_estado'] }
        : { status: 'paused', poner: { ap_estado: accion.estado, pausado_por_estado: true }, quitar: [] }
    }
  }
}

export type ResultadoEstado =
  | { ok: true; cambio: CambioPorEstado | null }
  | { ok: false; motivo: string }

/**
 * Metadata del listing tras intentar aplicar `objetivoEjecutado`, sobre una
 * lectura FRESCA. `estado_objetivo` se borra solo si sigue siendo el que se
 * ejecutó: si la propiedad cambió de estado mientras tanto, el objetivo nuevo
 * queda para el próximo tick (manda el último).
 */
export function metadataTrasEstado(
  fresca: unknown,
  objetivoEjecutado: CommercialStatus,
  resultado: ResultadoEstado,
  ahora: string,
): Record<string, unknown> {
  const previa = (fresca && typeof fresca === 'object' ? fresca : {}) as Record<string, unknown>
  const sigue = previa.estado_objetivo === objetivoEjecutado
  if (resultado.ok) {
    const c = resultado.cambio
    const quitar = [...(c?.quitar ?? []), 'estado_fallido', ...(sigue ? ['estado_objetivo'] : [])]
    return fusionarMetadata(previa, { quitar, poner: c?.poner ?? {} })
  }
  // Objetivo nuevo mientras se intentaba: los intentos empiezan de cero.
  if (!sigue) return fusionarMetadata(previa, { quitar: ['estado_fallido'] })
  const anterior = previa.estado_fallido as { objetivo?: unknown; intentos?: unknown } | undefined
  const intentosPrevios = anterior?.objetivo === objetivoEjecutado && typeof anterior.intentos === 'number' ? anterior.intentos : 0
  const intentos = intentosPrevios + 1
  const fallido = { objetivo: objetivoEjecutado, intentos, motivo: resultado.motivo, fecha: ahora }
  // Al tope se deja de reintentar: el objetivo se quita y el fallo queda a la vista (Reintentar).
  return intentos >= MAX_INTENTOS_ESTADO
    ? fusionarMetadata(previa, { quitar: ['estado_objetivo'], poner: { estado_fallido: fallido } })
    : fusionarMetadata(previa, { poner: { estado_fallido: fallido } })
}

// ─── Publicación sin duplicar ─────────────────────────────────────────────

/** Un intento de alta no se repite antes de esto (ML tarda en mostrar un aviso recién creado). */
export const ESPERA_REINTENTO_ALTA_MS = 5 * 60 * 1000

export interface IntentoPublicacion { token: string; desde: string; titulo?: string }

export function leerIntento(meta: Record<string, unknown>): IntentoPublicacion | null {
  const v = meta.publicacion as Record<string, unknown> | undefined
  if (!v || typeof v !== 'object') return null
  if (typeof v.token !== 'string' || typeof v.desde !== 'string') return null
  return { token: v.token, desde: v.desde, ...(typeof v.titulo === 'string' ? { titulo: v.titulo } : {}) }
}

/** true = hay un intento reciente (pudo haber creado el aviso y ML todavía no lo muestra): esperar. */
export function intentoReciente(intento: IntentoPublicacion | null, ahora: Date): boolean {
  if (!intento) return false
  const desde = Date.parse(intento.desde)
  if (Number.isNaN(desde)) return false
  return ahora.getTime() - desde < ESPERA_REINTENTO_ALTA_MS
}

/** Marca que viaja en `seller_custom_field` del aviso de ML para reconocerlo después. */
export function marcaAlta(listingId: string, token: string): string {
  return `pub:${listingId}:${token}`
}

export interface CandidatoMl { id: string; seller_custom_field?: string | null; permalink?: string | null; status?: string | null }

export type DecisionAdopcion =
  | { tipo: 'nuevo' }
  | { tipo: 'adoptar'; id: string; permalink: string | null }
  | { tipo: 'ambiguo'; ids: string[] }

/**
 * Entre los avisos de la cuenta que coinciden con el título, ¿hay uno creado
 * por el intento anterior? Se mira en TODOS los estados (un aviso recién
 * creado puede estar en revisión). Más de uno con la misma marca no debería
 * pasar nunca: se frena para revisión en vez de elegir uno al azar.
 */
export function decidirAdopcion(candidatos: readonly CandidatoMl[], marca: string): DecisionAdopcion {
  const iguales = candidatos.filter(c => c.seller_custom_field === marca && c.status !== 'closed')
  if (iguales.length === 0) return { tipo: 'nuevo' }
  if (iguales.length > 1) return { tipo: 'ambiguo', ids: iguales.map(c => c.id) }
  return { tipo: 'adoptar', id: iguales[0].id, permalink: iguales[0].permalink ?? null }
}

// ─── Alcance del tick ─────────────────────────────────────────────────────

/** Hosts de producción: el job de pg_cron llama a inmodf.com.ar. */
const HOSTS_PRODUCCION = new Set(['inmodf.com.ar', 'www.inmodf.com.ar'])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type Alcance =
  | { modo: 'completo' }
  | { modo: 'solo'; propiedades: string[] }
  | { modo: 'nada'; motivo: string }

/**
 * En producción el worker procesa todo. En cualquier otro host (las vistas
 * previas usan la MISMA base que producción) solo procesa las propiedades que
 * vienen en `solo=`: así una prueba nunca toca avisos reales. Sin `solo`, nada.
 */
export function alcanceDelTick(host: string, solo: string | null): Alcance {
  const ids = (solo ?? '').split(',').map(s => s.trim()).filter(Boolean)
  const validos = ids.filter(id => UUID.test(id))
  if (HOSTS_PRODUCCION.has(host.toLowerCase())) {
    return validos.length > 0 ? { modo: 'solo', propiedades: validos } : { modo: 'completo' }
  }
  if (validos.length === 0) return { modo: 'nada', motivo: 'Fuera de producción el worker solo procesa propiedades indicadas en solo=' }
  return { modo: 'solo', propiedades: validos }
}
