import { ultimos10Digitos } from '@/lib/phone/ultimos-digitos'
import { createClient } from '@supabase/supabase-js'
import { inicioDelDiaArgentina, finDelDiaArgentina } from '@/lib/filters/rango-fechas'
import { etapaCRM } from '@/lib/crm/etapas'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

// lib/supabase/deals.ts — helper de enganche (dynamic import: nunca rompe el flujo).
// Exportada para `POST /api/deals` con `from_deal_id` y para `undo-lost`
// (crm-ficha-y-llamadas, D9): ahí la llama la ruta, después de guardar el contacto.
export async function syncMailchimpBestEffort(dealId: string): Promise<void> {
  try {
    const { syncDealToMailchimp } = await import('@/lib/integrations/mailchimp/sync-deal')
    await syncDealToMailchimp(dealId)
  } catch (err) {
    console.warn('[mailchimp] hook sync failed (ignored):', err instanceof Error ? err.message : err)
  }
}

export type DealStage =
  | 'clase_gratuita'
  | 'request'
  | 'scheduled'
  | 'not_visited'
  | 'visited'
  | 'appraisal_sent'
  | 'followup'
  | 'captured'
  | 'lost'
  | 'comprador'

export const DEAL_STAGES: { key: DealStage; label: string; color: string }[] = [
  { key: 'clase_gratuita', label: 'Clase Gratuita', color: 'bg-cyan-500' },
  { key: 'request', label: 'Solicitud', color: 'bg-sky-500' },
  { key: 'scheduled', label: 'Coordinada', color: 'bg-blue-500' },
  { key: 'not_visited', label: 'No Realizada', color: 'bg-rose-400' },
  { key: 'visited', label: 'Visita Realizada', color: 'bg-amber-500' },
  { key: 'appraisal_sent', label: 'Tasación Entregada', color: 'bg-purple-500' },
  { key: 'followup', label: 'En Seguimiento', color: 'bg-orange-500' },
  { key: 'captured', label: 'Captada', color: 'bg-green-500' },
  { key: 'lost', label: 'Descartado', color: 'bg-red-500' },
  { key: 'comprador', label: 'Comprador', color: 'bg-teal-500' },
]

export interface DealInput {
  contact_id: string
  property_address: string
  scheduled_date?: string | null
  scheduled_time?: string | null
  origin?: string | null
  assigned_to?: string
  created_by?: string
  notes?: string | null
  property_type?: 'departamento' | 'casa' | 'ph' | 'otro'
  property_type_other?: string | null
  neighborhood?: string
  rooms?: number
  covered_area?: number | null
  /**
   * Stage inicial. Default 'scheduled' para preservar comportamiento de los
   * forms internos. Webhooks GHL pasan 'request' o 'clase_gratuita'.
   */
  stage?: DealStage
  // Columnas meta_* (+ origin_metadata) que `createFunnelLead` vuelca en el
  // MISMO insert cuando la landing capturó atribución de campaña — mismo shape
  // que devuelve `attributionToDealColumns` (lib/funnel/attribution.ts). Sin
  // esto, TypeScript igual dejaría pasar el spread de esas columnas (no se
  // valida "excess properties" contra un objeto esparcido), pero tiparlas acá
  // documenta que la tabla `deals` las tiene y evita que un futuro refactor que
  // arme el input en una variable intermedia las pierda en silencio.
  meta_campaign_id?: string | null
  meta_campaign_name?: string | null
  meta_adset_id?: string | null
  meta_adset_name?: string | null
  meta_ad_id?: string | null
  meta_ad_name?: string | null
  meta_placement?: string | null
  meta_site_source?: string | null
  origin_metadata?: unknown
}

/**
 * `autorId`: quién abre el proceso (null = el sistema). Obligatorio a propósito, igual que
 * en todas las funciones que escriben `stage` (crm-linea-de-tiempo D1): el trigger copia
 * `stage_changed_by` al historial, y un escritor que no lo mandara heredaría el autor del
 * cambio anterior.
 */
export async function createDeal(input: DealInput, autorId: string | null) {
  const { stage = 'scheduled', ...rest } = input
  const { data, error } = await getAdmin()
    .from('deals')
    .insert({ ...rest, stage, stage_changed_by: autorId })
    .select('id')
    .single()
  if (error) throw error
  return data.id as string
}

/**
 * Apply CRM-stage semantics to a query.
 *
 * The CRM exposes 10 stages, but the DB has 10 raw stages where `scheduled`
 * splits into TWO CRM stages depending on whether `scheduled_date` is set:
 *  - scheduled + scheduled_date NULL  → "solicitud"
 *  - scheduled + scheduled_date NOT NULL → "coordinada"
 *
 * "solicitud" also includes raw stage='request' (the GHL webhook variant).
 */
function applyCRMStageFilter<T>(q: T, crmStage: string): T {
  const query = q as any
  switch (crmStage) {
    case 'clase_gratuita': return query.eq('stage', 'clase_gratuita')
    case 'solicitud':
      // (stage='request') OR (stage='scheduled' AND scheduled_date IS NULL)
      return query.or('stage.eq.request,and(stage.eq.scheduled,scheduled_date.is.null)')
    case 'coordinada':
      return query.eq('stage', 'scheduled').not('scheduled_date', 'is', null)
    case 'no_realizada': return query.eq('stage', 'not_visited')
    case 'realizada': return query.eq('stage', 'visited')
    case 'entregada': return query.eq('stage', 'appraisal_sent')
    case 'seguimiento': return query.eq('stage', 'followup')
    case 'captada': return query.eq('stage', 'captured')
    case 'descartado': return query.eq('stage', 'lost')
    case 'comprador': return query.eq('stage', 'comprador')
    default: return query
  }
}

export async function getDeals(filters?: {
  stage?: string; crm_stage?: string; origin?: string; assigned_to?: string;
  from?: string; to?: string; limit?: number; offset?: number;
}) {
  const limit = filters?.limit ?? 50
  const offset = filters?.offset ?? 0

  function applyFilters<T>(q: T): T {
    let query = q as any
    // crm_stage takes precedence over raw stage when both are present
    if (filters?.crm_stage) query = applyCRMStageFilter(query, filters.crm_stage)
    else if (filters?.stage) query = query.eq('stage', filters.stage)
    if (filters?.origin) query = query.eq('origin', filters.origin)
    if (filters?.assigned_to) query = query.eq('assigned_to', filters.assigned_to)
    // Día ARGENTINO, no UTC — ver lib/filters/rango-fechas.ts.
    if (filters?.from) query = query.gte('created_at', inicioDelDiaArgentina(filters.from))
    if (filters?.to) query = query.lte('created_at', finDelDiaArgentina(filters.to))
    return query as T
  }

  const dataQuery = applyFilters(
    getAdmin()
      .from('deals')
      .select(`
        id, stage, property_address, property_type, neighborhood, rooms,
        scheduled_date, scheduled_time,
        origin, assigned_to, appraisal_id, property_id, notes,
        stage_changed_at, created_at,
        contacts:contact_id ( id, full_name, phone, email )
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
  )
  const { data, error, count } = await dataQuery.range(offset, offset + limit - 1)
  if (error) throw error

  // stageCounts — counts per RAW stage, ignoring stage/crm_stage filter so the
  // pipeline tarjetas siempre muestran totales completos del usuario. Origin,
  // assigned_to y rango de fecha sí se respetan.
  // Para distinguir solicitud vs coordinada (ambas viven en stage='scheduled')
  // contamos por separado las que tienen scheduled_date NULL.
  const countQuery = getAdmin().from('deals').select('stage, scheduled_date')
  let cq = countQuery
  if (filters?.origin) cq = cq.eq('origin', filters.origin)
  if (filters?.assigned_to) cq = cq.eq('assigned_to', filters.assigned_to)
  // Mismo corte que `applyFilters`: si los contadores de las tarjetas usaran
  // otro criterio de "día", no cuadrarían con el listado que tienen al lado.
  if (filters?.from) cq = cq.gte('created_at', inicioDelDiaArgentina(filters.from))
  if (filters?.to) cq = cq.lte('created_at', finDelDiaArgentina(filters.to))
  // OJO: sin `.range()` la API corta en 1000 filas sin avisar; pasando los 1000 procesos
  // estos contadores quedan cortos. Ninguna pantalla los usa desde crm-cartera-por-rol (la
  // lista del CRM lee `/api/crm/cartera`, que pagina): se dejan como estaban.
  const { data: stageRows, error: stageErr } = await cq
  if (stageErr) throw stageErr

  const stageCounts: Record<string, number> = {}
  const crmStageCounts: Record<string, number> = {}
  for (const row of stageRows || []) {
    stageCounts[row.stage] = (stageCounts[row.stage] || 0) + 1
    // La etapa del CRM sale de la MISMA regla que la cartera y la ficha (lib/crm/etapas.ts).
    const crmKey = etapaCRM(row)
    crmStageCounts[crmKey] = (crmStageCounts[crmKey] || 0) + 1
  }

  return { data: data || [], total: count ?? 0, stageCounts, crmStageCounts }
}

export async function getDeal(id: string) {
  const { data, error } = await getAdmin()
    .from('deals')
    .select(`
      *,
      contacts:contact_id ( * ),
      profiles:assigned_to ( id, full_name, email )
    `)
    .eq('id', id)
    .single()
  if (error) throw error
  return data
}

export async function updateDealStage(id: string, stage: DealStage, opciones: { autorId: string | null; notes?: string }) {
  const { notes } = opciones
  const updates: Record<string, unknown> = {
    stage,
    stage_changed_by: opciones.autorId,
    stage_changed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
  if (notes !== undefined) updates.notes = notes

  const { error } = await getAdmin().from('deals').update(updates).eq('id', id)
  if (error) throw error
  await syncMailchimpBestEffort(id)
}

/** Lo que `POST /api/deals` con `from_deal_id` necesita leer del proceso (D9, paso 2). */
export interface ProcesoParaConvertir {
  id: string
  stage: string
  scheduled_date: string | null
  origin: string | null
  assigned_to: string | null
  contact_id: string | null
  notes: string | null
  created_by: string | null
}

export async function leerProcesoParaConvertir(id: string): Promise<ProcesoParaConvertir | null> {
  const { data, error } = await getAdmin()
    .from('deals')
    .select('id, stage, scheduled_date, origin, assigned_to, contact_id, notes, created_by')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`leerProcesoParaConvertir: ${error.message}`)
  return (data as ProcesoParaConvertir | null) ?? null
}

export interface SolicitudDePersona {
  id: string
  stage: string
  scheduled_date: string | null
  origin: string | null
  assigned_to: string | null
  property_address: string | null
  created_at: string
  nombre: string | null
}

/**
 * Los procesos en etapa de solicitud de una persona (crm-coordinar-sin-copias, D2), del más
 * nuevo al más viejo. Con `contactId`, solo de ese contacto; si no, de TODOS los que tienen
 * ese email o teléfono: hay personas duplicadas. Cuáles se pueden convertir lo decide
 * `motivoNoConvertir`. LANZA si la base falla: es preferible reintentar a duplicar.
 */
export async function solicitudesDePersona(
  d: { contactId: string } | { email: string; telefono: string },
): Promise<SolicitudDePersona[]> {
  const supabase = getAdmin()
  const ids = new Set<string>()
  if ('contactId' in d) ids.add(d.contactId)
  else {
    const clave = ultimos10Digitos(d.telefono)
    // Sin distinguir mayúsculas; `%` y `_` escapados: si no, matchearían a otra persona.
    const patron = d.email.replace(/[\\%_]/g, '\\$&')
    const consultas = [supabase.from('contacts').select('id').ilike('email', patron).limit(50)]
    if (clave) consultas.push(supabase.from('contacts').select('id').eq('phone_norm', clave).limit(50))
    for (const { data, error } of await Promise.all(consultas)) {
      if (error) throw new Error(`solicitudesDePersona (contactos): ${error.message}`)
      for (const c of data ?? []) ids.add(c.id as string)
    }
  }
  if (ids.size === 0) return []
  const { data, error } = await supabase
    .from('deals')
    .select('id, stage, scheduled_date, origin, assigned_to, property_address, created_at, contacts(full_name)')
    .in('contact_id', [...ids])
    .in('stage', ['request', 'scheduled'])
    .order('created_at', { ascending: false })
  if (error) throw new Error(`solicitudesDePersona: ${error.message}`)
  type Fila = Omit<SolicitudDePersona, 'nombre'> & { contacts: { full_name: string | null } | null }
  return ((data ?? []) as unknown as Fila[]).map(({ contacts, ...f }) => ({ ...f, nombre: contacts?.full_name ?? null }))
}

/** Lo que `undo-lost` necesita del proceso (D9). */
export async function leerProcesoParaDeshacer(
  id: string,
): Promise<{ id: string; stage: string; lost_at: string | null; assigned_to: string | null } | null> {
  const { data, error } = await getAdmin()
    .from('deals')
    .select('id, stage, lost_at, assigned_to')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error(`leerProcesoParaDeshacer: ${error.message}`)
  return (data as { id: string; stage: string; lost_at: string | null; assigned_to: string | null } | null) ?? null
}

/**
 * La última fila del historial de etapas. Con service role: la RLS de
 * `deal_stage_history` no deja leer al asesor.
 */
export async function ultimoCambioDeEtapa(
  dealId: string,
): Promise<{ from_stage: string | null; to_stage: string; changed_at: string } | null> {
  const { data, error } = await getAdmin()
    .from('deal_stage_history')
    .select('from_stage, to_stage, changed_at')
    .eq('deal_id', dealId)
    .order('changed_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(`ultimoCambioDeEtapa: ${error.message}`)
  return (data as { from_stage: string | null; to_stage: string; changed_at: string } | null) ?? null
}

/**
 * Vuelve un proceso descartado a la etapa que tenía (D9). Filtra `stage = 'lost'` en el
 * propio `update`: si en el medio alguien lo movió, no toca nada y devuelve `false`.
 * Limpia `lost_at` solo si el descarte que se deshace es el que lo escribió: si no, el
 * embudo lo seguiría contando como perdido ese día. NO llama a Mailchimp (lo hace la ruta).
 */
export async function deshacerPerdido(
  id: string,
  d: { volverA: string; limpiarLostAt: boolean; autorId: string | null },
): Promise<boolean> {
  const ahora = new Date().toISOString()
  const updates: Record<string, unknown> = { stage: d.volverA, stage_changed_by: d.autorId, stage_changed_at: ahora, updated_at: ahora }
  if (d.limpiarLostAt) updates.lost_at = null
  const { data, error } = await getAdmin()
    .from('deals')
    .update(updates)
    .eq('id', id)
    .eq('stage', 'lost')
    .select('id')
  if (error) throw new Error(`deshacerPerdido: ${error.message}`)
  return (data ?? []).length > 0
}

/** Lo que la ruta calculó para convertir una solicitud (D9, paso 4). */
export interface CamposConversion {
  scheduled_date: string
  scheduled_time: string | null
  assigned_to: string
  property_address: string
  property_type: 'departamento' | 'casa' | 'ph' | 'otro'
  property_type_other: string | null
  neighborhood: string
  rooms: number
  covered_area: number | null
  /** Solo si hay que escribirlas: la ruta ya juntó las anteriores con el texto nuevo. */
  notes?: string | null
  /** Solo si el proceso no tenía `created_by` (la ruta lo decide con la fila leída). */
  created_by?: string
}

/**
 * Convierte una solicitud en tasación coordinada SIN crear otro proceso
 * (crm-ficha-y-llamadas, D9 paso 4). El filtro de etapa va en el propio `update`: si
 * entre la lectura de la ruta y esta escritura el proceso cambió de etapa, no se toca
 * nada y devuelve `false` (la ruta responde 409). Nunca escribe `contact_id` ni `origin`
 * (el proceso sigue contando como del embudo) y NO llama a Mailchimp: la sincronización
 * busca a la persona por el email del contacto, que la ruta guarda después.
 */
export async function convertirSolicitud(id: string, campos: CamposConversion, autorId: string | null): Promise<boolean> {
  const ahora = new Date().toISOString()
  // Lista cerrada: aunque la entrada traiga de más, al `update` va solo esto.
  const updates: Record<string, unknown> = {
    scheduled_date: campos.scheduled_date,
    scheduled_time: campos.scheduled_time,
    assigned_to: campos.assigned_to,
    property_address: campos.property_address,
    property_type: campos.property_type,
    property_type_other: campos.property_type_other,
    neighborhood: campos.neighborhood,
    rooms: campos.rooms,
    covered_area: campos.covered_area,
    stage: 'scheduled',
    stage_changed_by: autorId,
    stage_changed_at: ahora,
    updated_at: ahora,
  }
  if (campos.notes !== undefined) updates.notes = campos.notes
  if (campos.created_by !== undefined) updates.created_by = campos.created_by

  const { data, error } = await getAdmin()
    .from('deals')
    .update(updates)
    .eq('id', id)
    .or('stage.eq.request,and(stage.eq.scheduled,scheduled_date.is.null)')
    .select('id')
  if (error) throw new Error(`convertirSolicitud: ${error.message}`)
  return (data ?? []).length > 0
}

export async function updateDealNotes(id: string, notes: string) {
  const { error } = await getAdmin()
    .from('deals')
    .update({ notes, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) throw error
}

/**
 * `autorId`: poner el primer día a una tasación sin día la convierte en Coordinada, y el
 * trigger del historial lo anota con `stage_changed_by` (crm-linea-de-tiempo D1): por eso
 * también acá se escribe siempre, aunque `stage` no cambie.
 */
export async function updateDealSchedule(
  id: string,
  schedule: { scheduled_date: string | null; scheduled_time: string | null },
  autorId: string | null,
) {
  const { error } = await getAdmin()
    .from('deals')
    .update({
      stage_changed_by: autorId,
      scheduled_date: schedule.scheduled_date,
      scheduled_time: schedule.scheduled_time,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
  if (error) throw error
}

/**
 * Vincula la tasación al proceso. NO cambia la etapa: crear una tasación no es
 * entregarla. Entregarla es un acto del asesor, con su botón "Marcar Tasación
 * Entregada", que además dispara el email con el PDF.
 *
 * Antes esto movía el proceso a "Tasación Entregada", contra lo que decía el
 * comentario de la ruta que la llama ("crear ≠ entregar"). Efecto real: cada
 * tasación manual figuraba entregada sin estarlo, salteaba la visita —y con
 * ella el formulario de portales y landing— y el email de entrega no salía
 * nunca, porque ya estaba en esa etapa cuando el asesor apretaba el botón.
 */
export async function linkAppraisalToDeal(dealId: string, appraisalId: string) {
  const { error } = await getAdmin()
    .from('deals')
    .update({
      appraisal_id: appraisalId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', dealId)
  if (error) throw error
  await syncMailchimpBestEffort(dealId)
}

export async function linkPropertyToDeal(dealId: string, propertyId: string, autorId: string | null) {
  const { error } = await getAdmin()
    .from('deals')
    .update({
      property_id: propertyId,
      stage: 'captured',
      stage_changed_by: autorId,
      stage_changed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', dealId)
  if (error) throw error
  await syncMailchimpBestEffort(dealId)
}
