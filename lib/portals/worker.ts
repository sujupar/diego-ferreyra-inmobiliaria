import { createClient } from '@supabase/supabase-js'
import { ML_MAX_FOTOS_AVISO } from '@/lib/portals/photo-limits'
import type { Database } from '@/types/database.types'
import { initPortals, getAdapter } from '@/lib/portals'
import { writeAudit } from '@/lib/portals/audit'
import type { PortalName } from '@/lib/portals/types'
import { mensajeYDetalle } from '@/lib/portals/types'
import { nextStateAfterError, stripFlag, swapFlag, metadataFinalTrasEnvio } from '@/lib/portals/worker-logic'
import { ensurePublicSlug } from '@/lib/landing/assign-slug'
import { mlFetch } from '@/lib/portals/mercadolibre/client'
import { resolveCategory, buildTitle } from '@/lib/portals/mercadolibre/mapping'
import { fetchCategoryAttributes, getRawAttributes } from '@/lib/portals/mercadolibre/category-attributes'
import type { Property } from '@/lib/portals/types'
import { leerCambiosFicha, cambiosMlDesdeFicha, cambiosApDesdeFicha } from '@/lib/portals/cambios-ficha'
import { armarActualizacionMl } from '@/lib/portals/mercadolibre/edicion'
import { armarAvisoActualizado } from '@/lib/portals/argenprop/edicion'
import { MercadoLibreAdapter } from '@/lib/portals/mercadolibre/adapter'
import { ArgenpropAdapter } from '@/lib/portals/argenprop/adapter'
import { getApSchema } from '@/lib/portals/argenprop/field-schema'
import { fusionarMetadata, limiteReclamo } from '@/lib/portals/sincronizar-portal'
import { decidirAccionEstado, type AccionEstado } from '@/lib/portals/estado-portal'
import { isCommercialStatus } from '@/lib/properties/commercial-status'
import {
  cambioPorAccion, metadataTrasEstado, type ResultadoEstado,
  leerIntento, intentoReciente, marcaAlta, decidirAdopcion, type Alcance,
} from '@/lib/portals/worker-decisiones'
import { bloqueoPorEstado, metadataTrasPublicar } from '@/lib/portals/tras-publicar'
import { fichaConBorrador, parcheFichaAlPublicar } from '@/lib/portals/borrador-texto'
import { syncPortalPropertyMap } from '@/lib/portals/mapa-avisos'
import type { PublishResult } from '@/lib/portals/types'

type SB = ReturnType<typeof createClient<Database>>

/**
 * Para MercadoLibre, reconstruye las MlPayloadOptions desde el draft guardado en
 * property_listings.metadata (lo mismo que hace la ruta POST /ml-publish), para
 * que el worker (retries) publique con la configuración del wizard, no con los
 * defaults. Para otros portales devuelve {} (sus adapters ignoran opts).
 */
async function buildPublishOpts(
  portal: PortalName, property: Property, metadata: unknown, sellerCustomField?: string,
): Promise<unknown> {
  const meta = (metadata ?? {}) as Record<string, unknown>
  if (portal === 'argenprop') {
    // El Codigo ya registrado manda (puede ser un alternativo …r2): sin esto el
    // adaptador lo recalcula y la republicación saldría con otro código.
    return {
      attributeOverrides: (meta.ap_attributes ?? {}) as Record<string, { value_name?: string; value_id?: string }>,
      ...(typeof meta.codigo === 'string' && meta.codigo ? { codigo: meta.codigo } : {}),
    }
  }
  if (portal !== 'mercadolibre') return {}
  let allowedAttributeIds: Set<string> | undefined
  try {
    const cat = resolveCategory(property)
    // Sin categoría no filtramos: el error claro lo tira propertyToMlPayload.
    if (cat) {
      const { required, recommended } = await fetchCategoryAttributes(cat)
      allowedAttributeIds = new Set([...required, ...recommended].map(a => a.id))
    }
  } catch {
    allowedAttributeIds = undefined
  }
  return {
    attributeOverrides: (meta.ml_attributes ?? {}) as Record<string, { value_name?: string; value_id?: string }>,
    mediaChoice: (meta.media_choice as 'video' | 'tour' | 'none') ?? 'none',
    listingType: (meta.listing_type as string) ?? 'free',
    allowedAttributeIds,
    ...(sellerCustomField ? { sellerCustomField } : {}),
  }
}

/**
 * Techo de tiempo de UN tick. Netlify corta la función bastante antes de los
 * 60 s (`maxDuration` no aplica ahí, ver CLAUDE.md). Valor provisorio hasta
 * medirlo en la vista previa (tarea 0.4): ningún paso arranca si lo que queda
 * no alcanza para su peor caso, y lo que no entra lo toma el tick siguiente
 * (pg_cron corre cada minuto).
 */
export const TECHO_TICK_MS = 20_000
/** Peor caso medido a ojo por tipo de paso (lecturas + escrituras + portal). */
const PEOR_CASO_MS = { estado: 6_000, update: 8_000, publicar: 15_000, otro: 4_000 } as const
const LOTE = 5

interface Tick {
  supabase: SB
  /** null = todas las propiedades. */
  solo: string[] | null
  inicio: number
  salteadosPorTiempo: number
}

const alcanza = (t: Tick, ms: number) => Date.now() - t.inicio + ms <= TECHO_TICK_MS

export interface ResumenTick {
  alcance: Alcance['modo']
  estados: number
  actualizaciones: number
  publicaciones: number
  salteadosPorTiempo: number
  duracionMs: number
}

/**
 * Worker de publicación de portales. Orden del tick (design §3):
 *   1. estados    → el estado comercial llega a los portales (pausar, cerrar, reactivar…)
 *   2. updates    → cambios de la ficha a los avisos publicados o pausados
 *   3. publicaciones pendientes (republicar, reintentos)
 *   4. lo demás: bajas heredadas, pausas/cierres tras activarse, control de fotos
 *
 * Corre vía pg_cron → POST /api/cron/publish-listings (el scheduler de Netlify no
 * dispara en este sitio — ver CLAUDE.md). El alcance lo decide la ruta por el
 * host: fuera de producción solo procesa las propiedades de `solo=`.
 */
export async function runPublishWorker(alcance: Alcance): Promise<ResumenTick> {
  const inicio = Date.now()
  const vacio = { estados: 0, actualizaciones: 0, publicaciones: 0, salteadosPorTiempo: 0 }
  if (alcance.modo === 'nada') return { alcance: 'nada', ...vacio, duracionMs: 0 }
  await initPortals()
  const t: Tick = {
    supabase: createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!),
    solo: alcance.modo === 'solo' ? alcance.propiedades : null,
    inicio,
    salteadosPorTiempo: 0,
  }
  const estados = await processEstados(t)
  const actualizaciones = await processUpdates(t)
  const publicaciones = await processPublishes(t)
  if (alcanza(t, PEOR_CASO_MS.otro)) await processUnpublishes(t)
  if (alcanza(t, PEOR_CASO_MS.otro)) await processPausesAfterActive(t)
  if (alcanza(t, PEOR_CASO_MS.otro)) await processClosesAfterActive(t)
  if (alcanza(t, PEOR_CASO_MS.otro)) await processPictureChecks(t)
  const resumen: ResumenTick = {
    alcance: alcance.modo, estados, actualizaciones, publicaciones,
    salteadosPorTiempo: t.salteadosPorTiempo, duracionMs: Date.now() - inicio,
  }
  console.log('[publish-worker] tick', JSON.stringify(resumen))
  return resumen
}

/**
 * Reserva con vencimiento del listing (la misma que usan las rutas de la
 * ficha): dos procesos nunca trabajan el mismo aviso a la vez, y un corte de
 * Netlify no lo traba para siempre (vence a los 3 min).
 */
async function conReserva(t: Tick, listingId: string, trabajo: () => Promise<void>): Promise<boolean> {
  const token = crypto.randomUUID()
  const { data, error } = await t.supabase.rpc('reclamar_sync_listing', {
    p_listing: listingId, p_token: token, p_limite: limiteReclamo(new Date()),
  })
  if (error || data !== true) return false
  try {
    await trabajo()
  } finally {
    const { error: e } = await t.supabase.rpc('liberar_sync_listing', { p_listing: listingId, p_token: token })
    if (e) console.warn('[publish-worker] no se pudo liberar la reserva (vence sola en 3 min)', e.message)
  }
  return true
}

/** Relee la metadata (para fusionar sobre lo último, nunca sobre una foto vieja). */
async function metadataFresca(t: Tick, listingId: string): Promise<Record<string, unknown>> {
  const { data } = await t.supabase.from('property_listings').select('metadata').eq('id', listingId).maybeSingle()
  const m = data?.metadata
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {}
}

const comoMeta = (m: unknown): Record<string, unknown> =>
  m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {}

const PORTALES_SINCRONIZABLES = ['mercadolibre', 'argenprop'] as const
type PortalSinc = typeof PORTALES_SINCRONIZABLES[number]
const CON_AVISO = new Set(['published', 'paused', 'closed'])

// ─── 1. Estados ───────────────────────────────────────────────────────────

/** Estado vivo del aviso en el portal (ver EntradaEstado.vivo). */
async function leerEstadoVivo(portal: PortalSinc, externalId: string): Promise<string | null> {
  if (portal === 'mercadolibre') {
    const item = await mlFetch<{ status: string }>(`/items/${encodeURIComponent(externalId)}?attributes=status`)
    return item.status ?? null
  }
  const ap = getAdapter('argenprop')
  if (!(ap instanceof ArgenpropAdapter)) throw new Error('Argenprop no está conectado')
  const aviso = await ap.leerAviso(externalId)
  return aviso.Publicacion?.EstadoPublicacion ?? null
}

async function ejecutarAccionEstado(portal: PortalSinc, externalId: string, accion: AccionEstado): Promise<void> {
  const adapter = getAdapter(portal)
  if (portal === 'mercadolibre') {
    if (!(adapter instanceof MercadoLibreAdapter)) throw new Error('MercadoLibre no está conectado')
    if (accion.tipo === 'pausar') return adapter.pause(externalId)
    if (accion.tipo === 'cerrar') return adapter.unpublish(externalId)
    if (accion.tipo === 'reactivar' && accion.llamar) return adapter.reactivar(externalId)
    return
  }
  if (!(adapter instanceof ArgenpropAdapter)) throw new Error('Argenprop no está conectado')
  if (accion.tipo === 'ap_estado') return adapter.setEstado(externalId, accion.estado)
  if (accion.tipo === 'reactivar' && accion.llamar) return adapter.reactivar(externalId)
}

/**
 * Aplica `metadata.estado_objetivo` (lo anota el trigger de la ficha cuando
 * cambia el estado comercial) en cada aviso. Decide `decidirAccionEstado`;
 * acá solo se lee el vivo, se ejecuta y se escribe.
 */
async function processEstados(t: Tick): Promise<number> {
  let q = t.supabase.from('property_listings').select('*')
    .in('portal', [...PORTALES_SINCRONIZABLES])
    .not('metadata->estado_objetivo', 'is', null)
  if (t.solo) q = q.in('property_id', t.solo)
  const { data: listings, error } = await q.limit(LOTE)
  if (error) { console.error('[estados] consulta', error.message); return 0 }

  let hechos = 0
  for (const l of listings ?? []) {
    if (!alcanza(t, PEOR_CASO_MS.estado)) { t.salteadosPorTiempo++; continue }
    const portal = l.portal as PortalSinc
    if (!getAdapter(portal)?.enabled) continue
    await conReserva(t, l.id, async () => {
      const { data: fila } = await t.supabase.from('property_listings').select('*').eq('id', l.id).maybeSingle()
      if (!fila) return
      const meta = comoMeta(fila.metadata)
      const objetivo = meta.estado_objetivo
      if (!isCommercialStatus(objetivo)) {
        // Valor que no entendemos: se descarta para que no trabe la cola.
        await t.supabase.from('property_listings')
          .update({ metadata: fusionarMetadata(await metadataFresca(t, l.id), { quitar: ['estado_objetivo'] }) as never })
          .eq('id', l.id)
        return
      }
      const { data: prop } = await t.supabase.from('properties').select('operation_type').eq('id', fila.property_id).maybeSingle()

      let accion: AccionEstado = { tipo: 'nada' }
      let resultado: ResultadoEstado
      try {
        const vivo = fila.external_id && CON_AVISO.has(fila.status) ? await leerEstadoVivo(portal, fila.external_id) : null
        accion = decidirAccionEstado({
          portal, objetivo, operacion: prop?.operation_type ?? null, listingStatus: fila.status,
          marcas: { pausado_por_estado: meta.pausado_por_estado === true, cerrado_por_estado: meta.cerrado_por_estado === true },
          vivo,
        })
        // ML todavía revisa el aviso: no deja cambiarle el estado. Próximo tick.
        if (accion.tipo === 'esperar') return
        if (fila.external_id) await ejecutarAccionEstado(portal, fila.external_id, accion)
        resultado = { ok: true, cambio: cambioPorAccion(accion, portal, objetivo) }
      } catch (err) {
        resultado = { ok: false, motivo: mensajeYDetalle(err).paraElLog }
      }

      const ahora = new Date().toISOString()
      const metadata = metadataTrasEstado(await metadataFresca(t, l.id), objetivo, resultado, ahora)
      const cambio = resultado.ok ? resultado.cambio : null
      await t.supabase.from('property_listings').update({
        metadata: metadata as never,
        ...(cambio?.status ? { status: cambio.status } : {}),
        // Republicar: vuelve a la cola de alta, como un aviso nuevo.
        ...(cambio?.aLaCola ? { next_attempt_at: ahora, attempts: 0, last_error: null } : {}),
      }).eq('id', l.id)

      if (accion.tipo !== 'nada' || !resultado.ok) {
        hechos++
        await writeAudit(t.supabase, {
          listingId: l.id, propertyId: fila.property_id, portal,
          eventType: !resultado.ok ? 'failed' : accion.tipo === 'cerrar' || accion.tipo === 'pausar' ? 'unpublished' : 'updated',
          payload: { origen: 'estado', objetivo, accion },
          ...(!resultado.ok ? { errorMessage: resultado.motivo } : {}),
        })
      }
    })
  }
  return hechos
}

/**
 * Verifica que ML haya descargado las fotos OK. ML procesa las pictures de forma
 * asíncrona (~1-2 min): mientras el item está not_yet_active muestra un placeholder
 * "processing-image". El wizard setea `needs_picture_check` al publicar; este tick,
 * una vez que el item pasa a active, lee pictures[] y si alguna quedó en placeholder
 * (falló la descarga) o faltan respecto a las enviadas, marca metadata.picture_issues.
 */
async function processPictureChecks(t: Tick) {
  const supabase = t.supabase
  let q = t.supabase
    .from('property_listings')
    .select('*')
    .eq('portal', 'mercadolibre')
    .contains('metadata', { needs_picture_check: true })
  if (t.solo) q = q.in('property_id', t.solo)
  const { data: listings } = await q.limit(LOTE)

  if (!listings || listings.length === 0) return

  for (const listing of listings) {
    if (!listing.external_id) {
      await supabase
        .from('property_listings')
        .update({ metadata: stripFlag(listing.metadata, 'needs_picture_check') as never })
        .eq('id', listing.id)
      continue
    }
    try {
      const item = await mlFetch<{ status: string; pictures?: { secure_url?: string }[] }>(`/items/${listing.external_id}`)
      if (item.status === 'not_yet_active') continue // ML todavía procesa; reintentar próximo tick

      const pics = item.pictures ?? []
      const failed = pics.filter(p => !p.secure_url || String(p.secure_url).includes('processing-image')).length
      const { data: prop } = await supabase.from('properties').select('photos').eq('id', listing.property_id).maybeSingle()
      const expected = Math.min(((prop?.photos as string[] | null) ?? []).length, ML_MAX_FOTOS_AVISO)
      const missing = Math.max(0, expected - pics.length)

      const meta = stripFlag(listing.metadata, 'needs_picture_check')
      if (failed > 0 || missing > 0) {
        ;(meta as Record<string, unknown>).picture_issues = { expected, registered: pics.length, failed, missing }
        await supabase.from('property_listings').update({
          metadata: meta as never,
          last_error: `Fotos: ${pics.length - failed}/${expected} OK en ML (${failed} fallaron, ${missing} no se registraron).`,
        }).eq('id', listing.id)
        await writeAudit(supabase, {
          listingId: listing.id,
          propertyId: listing.property_id,
          portal: 'mercadolibre',
          eventType: 'updated',
          errorMessage: `picture_issues: ${failed} fallaron, ${missing} faltan de ${expected}`,
        })
      } else {
        await supabase.from('property_listings').update({ metadata: meta as never }).eq('id', listing.id)
      }
    } catch (err) {
      console.error(`[picture-check] ${listing.external_id}`, err)
    }
  }
}

/**
 * Cierra items marcados con `metadata.needs_close_after_active = true`.
 * El wizard setea el flag cuando el asesor toca "Cerrar definitivamente" pero el
 * item está en `not_yet_active` (ML solo permite cerrar desde `active`). Este
 * tick chequea si ya pasó a `active` y lo cierra. Solo MercadoLibre.
 */
async function processClosesAfterActive(t: Tick) {
  const supabase = t.supabase
  let q = t.supabase
    .from('property_listings')
    .select('*')
    .eq('portal', 'mercadolibre')
    .contains('metadata', { needs_close_after_active: true })
  if (t.solo) q = q.in('property_id', t.solo)
  const { data: listings } = await q.limit(LOTE)

  if (!listings || listings.length === 0) return

  for (const listing of listings) {
    if (!listing.external_id) {
      await supabase
        .from('property_listings')
        .update({ metadata: stripFlag(listing.metadata, 'needs_close_after_active') as never })
        .eq('id', listing.id)
      continue
    }
    try {
      const item = await mlFetch<{ status: string }>(`/items/${listing.external_id}?attributes=status`)
      if (item.status === 'active') {
        await mlFetch(`/items/${listing.external_id}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'closed' }),
        })
        await supabase
          .from('property_listings')
          .update({
            status: 'closed',
            metadata: stripFlag(listing.metadata, 'needs_close_after_active') as never,
            last_error: null,
          })
          .eq('id', listing.id)
        await writeAudit(supabase, {
          listingId: listing.id,
          propertyId: listing.property_id,
          portal: 'mercadolibre',
          eventType: 'unpublished',
        })
      } else if (item.status === 'closed') {
        await supabase
          .from('property_listings')
          .update({
            status: 'closed',
            metadata: stripFlag(listing.metadata, 'needs_close_after_active') as never,
          })
          .eq('id', listing.id)
      }
      // Si sigue not_yet_active, dejamos el flag para el próximo tick.
    } catch (err) {
      console.error(`[close-after-active] ${listing.external_id}`, err)
    }
  }
}

async function processPausesAfterActive(t: Tick) {
  const supabase = t.supabase
  let q = t.supabase
    .from('property_listings')
    .select('*')
    .eq('portal', 'mercadolibre')
    .contains('metadata', { needs_pause_after_active: true })
  if (t.solo) q = q.in('property_id', t.solo)
  const { data: listings } = await q.limit(LOTE)

  if (!listings || listings.length === 0) return

  for (const listing of listings) {
    if (!listing.external_id) {
      await supabase
        .from('property_listings')
        .update({ metadata: stripFlag(listing.metadata, 'needs_pause_after_active') as never })
        .eq('id', listing.id)
      continue
    }
    try {
      const item = await mlFetch<{ status: string }>(
        `/items/${listing.external_id}?attributes=status`,
      )
      if (item.status === 'active') {
        await mlFetch(`/items/${listing.external_id}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'paused' }),
        })
        await supabase
          .from('property_listings')
          .update({
            status: 'paused',
            metadata: stripFlag(listing.metadata, 'needs_pause_after_active') as never,
            last_error: null,
          })
          .eq('id', listing.id)
        await writeAudit(supabase, {
          listingId: listing.id,
          propertyId: listing.property_id,
          portal: 'mercadolibre',
          eventType: 'unpublished',
        })
      } else if (item.status === 'closed' || item.status === 'paused') {
        await supabase
          .from('property_listings')
          .update({
            status: item.status,
            metadata: stripFlag(listing.metadata, 'needs_pause_after_active') as never,
          })
          .eq('id', listing.id)
      }
    } catch (err) {
      console.error(`[pause-after-active] ${listing.external_id}`, err)
    }
  }
}

async function processUnpublishes(t: Tick) {
  const supabase = t.supabase
  let q = t.supabase
    .from('property_listings')
    .select('*')
    .eq('status', 'published')
    .contains('metadata', { needs_unpublish: true })
  if (t.solo) q = q.in('property_id', t.solo)
  const { data: listings } = await q.limit(LOTE)

  for (const listing of listings ?? []) {
    const adapter = getAdapter(listing.portal as PortalName)
    if (!adapter || !adapter.enabled || !listing.external_id) continue

    const metaWithProgress = swapFlag(listing.metadata, 'needs_unpublish', 'unpublish_in_progress')
    const { data: locked } = await supabase
      .from('property_listings')
      .update({ metadata: metaWithProgress as never })
      .eq('id', listing.id)
      .contains('metadata', { needs_unpublish: true })
      .select()
      .maybeSingle()
    if (!locked) continue

    try {
      await adapter.unpublish(listing.external_id)
      const meta = stripFlag(locked.metadata, 'unpublish_in_progress')
      await supabase.from('property_listings').update({
        status: 'paused',
        metadata: meta as never,
      }).eq('id', listing.id)
      await writeAudit(supabase, {
        listingId: listing.id,
        propertyId: listing.property_id,
        portal: listing.portal as PortalName,
        eventType: 'unpublished',
      })
    } catch (err) {
      const meta = stripFlag(locked.metadata, 'unpublish_in_progress')
      ;(meta as Record<string, unknown>).needs_unpublish = true
      await supabase.from('property_listings').update({ metadata: meta as never }).eq('id', listing.id)
      console.error(`[unpublish-listing] ${listing.portal} ${listing.id}`, err)
    }
  }
}

/** Para comparar el texto vivo de ML con el de la ficha sin reenviarlo por un espacio de más. */
const mismoTexto = (a: string, b: string) =>
  a.normalize('NFC').replace(/\r\n/g, '\n').trim() === b.normalize('NFC').replace(/\r\n/g, '\n').trim()

// ─── 2. Cambios de la ficha ───────────────────────────────────────────────

/**
 * Manda a cada aviso (publicado O pausado: así queda listo cuando vuelva) solo
 * los campos de la ficha que cambiaron (`cambios_ficha`), sobre el aviso VIVO.
 * En Argenprop el PUT no cambia el estado del aviso (sonda 0.1), así que no se
 * excluye ninguno y no hay que reaplicar `ap_estado`.
 */
async function processUpdates(t: Tick): Promise<number> {
  let q = t.supabase.from('property_listings').select('*')
    .in('portal', [...PORTALES_SINCRONIZABLES])
    .in('status', ['published', 'paused'])
    .contains('metadata', { needs_update: true })
  if (t.solo) q = q.in('property_id', t.solo)
  const { data: listings, error } = await q.limit(LOTE)
  if (error) { console.error('[updates] consulta', error.message); return 0 }

  let hechos = 0
  for (const l of listings ?? []) {
    if (!alcanza(t, PEOR_CASO_MS.update)) { t.salteadosPorTiempo++; continue }
    const portal = l.portal as PortalSinc
    const adapter = getAdapter(portal)
    if (!adapter?.enabled || !l.external_id) continue

    await conReserva(t, l.id, async () => {
      const { data: fila } = await t.supabase.from('property_listings').select('*').eq('id', l.id).maybeSingle()
      if (!fila?.external_id || !['published', 'paused'].includes(fila.status)) return
      const meta = comoMeta(fila.metadata)
      if (meta.needs_update !== true) return
      // La versión que se toma: si la ficha cambia durante el envío, el trigger la sube
      // y el cambio nuevo queda para el próximo tick (metadataFinalTrasEnvio).
      const versionTomada = typeof meta.ficha_version === 'number' ? meta.ficha_version : null
      const campos = leerCambiosFicha(meta)

      const { data: property } = await t.supabase.from('properties').select('*').eq('id', fila.property_id).maybeSingle()
      if (!property) return

      const guardar = async (resultado: { ok: true } | { ok: false; motivo: string }) => {
        const metadata = metadataFinalTrasEnvio(await metadataFresca(t, l.id), resultado, versionTomada)
        await t.supabase.from('property_listings')
          .update({ metadata: metadata as never, ...(resultado.ok ? { last_error: null } : { last_error: resultado.motivo }) })
          .eq('id', l.id)
      }

      if (campos.length === 0) {
        // Marca sin campos (trigger viejo): no sabemos qué cambió, y reenviar la
        // ficha entera pisaría lo corregido a mano en el portal. Se limpia sin enviar.
        await guardar({ ok: true })
        return
      }
      try {
        let cambiados: string[] = []
        if (portal === 'mercadolibre' && adapter instanceof MercadoLibreAdapter) {
          const { item, descripcion } = await adapter.leerAviso(fila.external_id)
          const floorsVivo = item.attributes.find(a => a.id === 'FLOORS')?.value_name ?? null
          const cambios = cambiosMlDesdeFicha(campos, property, {
            mediaChoice: typeof meta.media_choice === 'string' ? meta.media_choice : undefined,
            floorsVivo,
          })
          const raw = await getRawAttributes(item.category_id)
          const r = armarActualizacionMl(item, cambios, raw)
          const descripcionNueva = cambios.descripcion !== undefined && !mismoTexto(cambios.descripcion, descripcion)
            ? cambios.descripcion : undefined
          if (r.cambiados.length > 0 || descripcionNueva !== undefined) {
            await adapter.enviarEdicion(fila.external_id, r.cambiados.length > 0 ? r.body : {}, descripcionNueva)
          }
          cambiados = [...r.cambiados, ...(descripcionNueva !== undefined ? ['descripcion'] : [])]
        } else if (portal === 'argenprop' && adapter instanceof ArgenpropAdapter) {
          const aviso = await adapter.leerAviso(fila.external_id)
          const sch = getApSchema(property)
          const r = armarAvisoActualizado(aviso, cambiosApDesdeFicha(campos, property), [...sch.required, ...sch.recommended], adapter.idAnunciante())
          cambiados = r.cambiados
          if (cambiados.length > 0) await adapter.enviarAviso(r.dto)
        }
        await guardar({ ok: true })
        hechos++
        if (cambiados.length > 0) {
          await writeAudit(t.supabase, {
            listingId: l.id, propertyId: fila.property_id, portal,
            eventType: 'updated', payload: { origen: 'ficha', cambiados },
          })
        }
      } catch (err) {
        const { paraElLog } = mensajeYDetalle(err)
        await guardar({ ok: false, motivo: paraElLog })
        hechos++
        await writeAudit(t.supabase, {
          listingId: l.id, propertyId: fila.property_id, portal,
          eventType: 'failed', errorMessage: paraElLog, payload: { origen: 'ficha', campos },
        })
        console.error(`[update-listing] ${portal} ${l.id}`, paraElLog)
      }
    })
  }
  return hechos
}

// ─── 3. Altas pendientes (republicar, reintentos) ─────────────────────────

/**
 * Publica los listings en `pending` sin duplicar avisos:
 *  - toma la reserva con vencimiento (no `status='publishing'`, que quedaba
 *    trabado si Netlify cortaba la función);
 *  - anota `metadata.publicacion = {token, desde, titulo}` ANTES de llamar al
 *    portal, y en ML el aviso lleva `seller_custom_field = pub:<listing>:<token>`;
 *  - si un intento anterior quedó a medias, espera 5 min y busca el aviso por
 *    título + marca: si lo encuentra, lo adopta en vez de crear otro. En AP el
 *    alta con el mismo Codigo ya actualiza el aviso vivo (publicarConCodigoLibre);
 *  - relee el estado comercial justo antes: si la propiedad ya no está
 *    disponible, no publica y deja `closed` + `cerrado_por_estado` (vuelve sola
 *    cuando esté disponible).
 * En modo `solo` (vista previa) toma también los que tienen `next_attempt_at`
 * en el futuro: así la QA no compite con el worker de producción.
 */
async function processPublishes(t: Tick): Promise<number> {
  let q = t.supabase.from('property_listings').select('*').eq('status', 'pending')
    .in('portal', [...PORTALES_SINCRONIZABLES])
  q = t.solo ? q.in('property_id', t.solo) : q.lte('next_attempt_at', new Date().toISOString())
  const { data: listings, error } = await q.order('next_attempt_at', { ascending: true }).limit(LOTE)
  if (error) { console.error('[publish-listings] consulta', error.message); return 0 }

  let hechos = 0
  for (const l of listings ?? []) {
    if (!alcanza(t, PEOR_CASO_MS.publicar)) { t.salteadosPorTiempo++; continue }
    const portal = l.portal as PortalSinc
    const adapter = getAdapter(portal)
    if (!adapter) { console.warn(`[publish-listings] no adapter for ${portal}`); continue }
    if (!adapter.enabled) {
      await writeAudit(t.supabase, { listingId: l.id, propertyId: l.property_id, portal, eventType: 'skipped_disabled' })
      continue
    }

    await conReserva(t, l.id, async () => {
      const { data: fila } = await t.supabase.from('property_listings').select('*').eq('id', l.id).maybeSingle()
      if (!fila || fila.status !== 'pending') return
      const meta = comoMeta(fila.metadata)
      const intento = leerIntento(meta)
      // Un intento reciente pudo haber creado el aviso y ML todavía no lo muestra en la búsqueda.
      if (intentoReciente(intento, new Date())) return

      const { data: property } = await t.supabase.from('properties').select('*').eq('id', fila.property_id).maybeSingle()
      if (!property) {
        await t.supabase.from('property_listings').update({ status: 'failed', last_error: 'Property not found' }).eq('id', l.id)
        return
      }

      const bloqueo = bloqueoPorEstado(property)
      if (bloqueo) {
        await t.supabase.from('property_listings').update({
          status: 'closed',
          metadata: fusionarMetadata(await metadataFresca(t, l.id), { quitar: ['publicacion'], poner: { cerrado_por_estado: true } }) as never,
        }).eq('id', l.id)
        await writeAudit(t.supabase, {
          listingId: l.id, propertyId: fila.property_id, portal,
          eventType: 'unpublished', payload: { origen: 'estado', motivo: bloqueo },
        })
        hechos++
        return
      }

      const aPublicar = fichaConBorrador(property, meta)
      try {
        let result: PublishResult | null = null
        if (portal === 'mercadolibre' && adapter instanceof MercadoLibreAdapter && intento?.titulo) {
          const decision = decidirAdopcion(await adapter.buscarCandidatos(intento.titulo), marcaAlta(fila.id, intento.token))
          if (decision.tipo === 'ambiguo') {
            const motivo = `Hay más de un aviso en MercadoLibre creado por el mismo intento (${decision.ids.join(', ')}). Revisalos a mano antes de reintentar.`
            await t.supabase.from('property_listings').update({ status: 'failed', last_error: motivo }).eq('id', l.id)
            await writeAudit(t.supabase, { listingId: l.id, propertyId: fila.property_id, portal, eventType: 'failed', errorMessage: motivo })
            hechos++
            return
          }
          if (decision.tipo === 'adoptar') {
            result = { externalId: decision.id, externalUrl: decision.permalink ?? '', metadata: { adoptado: true } }
          }
        }

        if (!result) {
          const token = crypto.randomUUID()
          const titulo = portal === 'mercadolibre' ? buildTitle(aPublicar) : undefined
          await t.supabase.from('property_listings').update({
            metadata: fusionarMetadata(await metadataFresca(t, l.id), {
              poner: { publicacion: { token, desde: new Date().toISOString(), ...(titulo ? { titulo } : {}) } },
            }) as never,
          }).eq('id', l.id)
          const opts = await buildPublishOpts(portal, aPublicar, meta, portal === 'mercadolibre' ? marcaAlta(fila.id, token) : undefined)
          result = await adapter.publish(aPublicar, opts)
        }

        // El título y el texto del asistente pasan a la ficha recién al publicar.
        const parcheFicha = parcheFichaAlPublicar(property, meta)
        if (Object.keys(parcheFicha).length > 0) {
          const { error: errFicha } = await t.supabase.from('properties').update(parcheFicha).eq('id', fila.property_id)
          if (errFicha) console.warn('[publish-listings] no se pudo pasar el título/texto a la ficha', errFicha.message)
        }

        const avisoId = (result.metadata?.avisoId as number | undefined) ?? null
        const metadata = metadataTrasPublicar(await metadataFresca(t, l.id), {
          portal,
          externalIdAnterior: fila.external_id,
          externalIdNuevo: result.externalId,
          listingTypeUsado: result.metadata?.listingTypeUsed as string | undefined,
          codigo: result.metadata?.codigo as string | undefined,
          avisoId,
        })
        await t.supabase.from('property_listings').update({
          status: 'published',
          external_id: result.externalId,
          external_url: result.externalUrl,
          last_published_at: new Date().toISOString(),
          last_error: null,
          attempts: (fila.attempts ?? 0) + 1,
          metadata: metadata as never,
        }).eq('id', l.id)
        hechos++
        await writeAudit(t.supabase, {
          listingId: l.id, propertyId: fila.property_id, portal, eventType: 'published',
          payload: { externalId: result.externalId, externalUrl: result.externalUrl, ...(result.metadata?.adoptado ? { adoptado: true } : {}) },
        })
        // Mapa de consultas en modo agregar: el aviso viejo sigue atribuido y el
        // nuevo hereda quién MUESTRA la propiedad.
        try {
          const codigoMapa = portal === 'argenprop' ? String(avisoId ?? result.externalId) : result.externalId
          const idAnterior = portal === 'argenprop'
            ? (meta.aviso_id != null ? String(meta.aviso_id) : null)
            : fila.external_id
          await syncPortalPropertyMap(t.supabase, portal, aPublicar, codigoMapa, result.externalUrl, { idAnterior })
        } catch (mapErr) {
          console.warn('[publish-listings] mapa de consultas', mapErr)
        }
        try {
          await ensurePublicSlug(t.supabase, fila.property_id)
        } catch (slugErr) {
          console.warn('[publish-listings] ensurePublicSlug failed', slugErr)
        }
      } catch (err) {
        // `publicacion` queda anotada a propósito: si el portal creó el aviso y
        // la respuesta se perdió, el próximo intento lo encuentra y lo adopta.
        const state = nextStateAfterError(fila.attempts ?? 0, err)
        await t.supabase.from('property_listings').update({
          status: state.status, attempts: state.attempts,
          next_attempt_at: state.next_attempt_at, last_error: state.last_error,
        }).eq('id', l.id)
        hechos++
        await writeAudit(t.supabase, {
          listingId: l.id, propertyId: fila.property_id, portal,
          eventType: state.status === 'pending' ? 'retried' : 'failed',
          errorMessage: state.last_error,
          payload: state.status === 'pending' ? { attempts: state.attempts, next_attempt_at: state.next_attempt_at } : undefined,
        })
      }
    })
  }
  return hechos
}
