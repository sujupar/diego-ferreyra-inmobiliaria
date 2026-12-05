import { createClient } from '@supabase/supabase-js'
import { createDeal } from '@/lib/supabase/deals'
import { attributionToDealColumns, type FunnelAttribution } from '@/lib/funnel/attribution'
import { FUNNEL_PLACEHOLDER_LABEL, buildPlaceholderAddress } from '@/lib/funnel/placeholder'
import { ultimos10Digitos } from '@/lib/phone/ultimos-digitos'
import { ETAPAS_ABIERTAS, elegirProcesoAbierto, notaDeReenvio, direccionReal, type ProcesoCandidato } from '@/lib/funnel/proceso-abierto'

export type FunnelKind = 'tasacion' | 'clase'

interface FunnelMapping {
  stage: 'request' | 'clase_gratuita'
  origin: 'embudo' | 'clase_gratuita'
  placeholderLabel: string
  notify: 'appraisal_request' | 'class'
}

/** Mapea el funnel al stage/origin/notificación del CRM. Puro (testeable). */
export function resolveFunnelMapping(funnel: FunnelKind): FunnelMapping {
  if (funnel === 'clase') {
    return { stage: 'clase_gratuita', origin: 'clase_gratuita', placeholderLabel: FUNNEL_PLACEHOLDER_LABEL.clase, notify: 'class' }
  }
  return { stage: 'request', origin: 'embudo', placeholderLabel: FUNNEL_PLACEHOLDER_LABEL.tasacion, notify: 'appraisal_request' }
}

// Cliente admin sin tipar (igual que lib/supabase/deals.ts y tasks.ts): el tipo
// generado `Database` está incompleto (no incluye la tabla `contacts`), así que
// tiparlo rompería el `.from('contacts')`. Seguimos la convención del repo.
function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}

export interface FunnelLeadInput {
  funnel: FunnelKind
  name: string
  email: string | null
  phone: string | null
  propertyLocation?: string | null
  tipoCliente?: string | null
  message?: string | null
  /**
   * Atribución de campaña (UTM/Meta) capturada en la landing. Se vuelca a las
   * columnas `meta_*` del deal en el MISMO insert (ver `attributionToDealColumns`)
   * — así la notificación diferida, que lee el deal de la base, ya la ve. Antes
   * esto se escribía con un UPDATE posterior en `POST /api/funnel/submit`,
   * DESPUÉS de notificar: el email siempre mostraba la campaña vacía.
   */
  attribution?: FunnelAttribution | null
  /** Variante A/B de la landing. null para todo lo anterior al experimento. */
  landingVariant?: 'A' | 'B' | null
  /** Barrio elegido en la landing de propietarios (columna `deals.neighborhood`). */
  neighborhood?: string | null
  /** Ambientes elegidos en la landing de propietarios (columna `deals.rooms`). */
  rooms?: number | null
  /** Landing distinta de `/tasacion-directa` por la que entró. */
  landingKey?: 'propietarios' | null
}

/** Línea de la nota del deal que dice por qué landing entró y qué contestó. Pura. */
export function notaLandingPropietarios(input: {
  landingKey?: string | null
  neighborhood?: string | null
  rooms?: number | null
}): string | null {
  if (input.landingKey !== 'propietarios') return null
  const partes = ['Llegó por la landing de propietarios de 3 ambientes o más (/tasacion-propietarios).']
  if (input.neighborhood?.trim()) partes.push(`Zona: ${input.neighborhood.trim()}.`)
  if (input.rooms) partes.push(`Ambientes: ${input.rooms >= 5 ? '5 o más' : input.rooms}.`)
  return partes.join(' ')
}

export interface FunnelLeadResult {
  contactId: string
  dealId: string
  /**
   * La persona ya tenía un proceso de tasación abierto y el envío se anotó ahí en vez
   * de crear otro (crm-un-proceso-por-recorrido, D7). Trae la etapa de ese proceso,
   * que decide qué avisos se omiten (`avisosQueSeOmiten`).
   */
  reusado?: { etapa: string }
}

/**
 * Crea (o reutiliza) el contacto y crea el deal del funnel. Nada más.
 *
 * ESTO ES TODO LO QUE PASA MIENTRAS LA PERSONA ESPERA. Los seis avisos que
 * antes colgaban de acá —tarea de coordinación, email, Mailchimp, stitching de
 * la sesión anónima y el evento de conversión a Meta— se encolan en
 * `funnel_lead_jobs` y los ejecuta `lib/funnel/side-effects-worker.ts`. El
 * motivo está escrito con sangre: el 2026-08-08 el POST a Resend colgó 34 s
 * dentro de este camino y el visitante se llevó un 504 aunque su lead ya estaba
 * en el CRM.
 *
 * NO agregar acá ninguna llamada a un tercero. Si hace falta un aviso nuevo,
 * es un `kind` nuevo en la cola.
 */
export async function crearContactoYDeal(input: FunnelLeadInput): Promise<FunnelLeadResult> {
  const supabase = admin()
  const map = resolveFunnelMapping(input.funnel)
  const name = input.name.trim()
  const email = input.email?.trim() || null
  const phone = input.phone?.trim() || null

  // 1) Dedup contacto: email (ilike) → phone (por últimos 10 dígitos) → crear
  let resolvedContactId: string | null = null
  let telefonoDelContacto: string | null = null
  if (email) {
    // ESCAPAR LOS COMODINES DEL PATRÓN, siempre. En `ilike`, `%` y `_` son
    // comodines de LIKE: sin esto, un POST con email "a%@gmail.com" (que la
    // validación permisiva del 2026-08-15 deja pasar, y "_" era legal desde
    // siempre: john_doe@gmail.com) matchea el contacto de OTRA persona y el
    // deal nuevo queda colgado del contacto equivocado. Encontrado por la
    // revisión adversarial ANTES de deployar, verificado contra la base real.
    const patron = email.replace(/[\\%_]/g, '\\$&')
    const { data } = await supabase.from('contacts').select('id, phone').ilike('email', patron).maybeSingle()
    if (data) {
      resolvedContactId = data.id as string
      telefonoDelContacto = (data.phone as string | null) ?? null
    }
  }
  if (!resolvedContactId && phone) {
    // Por últimos 10 dígitos (`phone_norm`, columna generada + índice), NUNCA
    // por igualdad exacta: '+5491149372737' y '+541149372737' son el mismo
    // teléfono (el "9" argentino) y el `.eq('phone', ...)` de antes no los
    // matcheaba — así se acumularon contactos duplicados (Ada, Susana,
    // Eduardo... verificado en la base) y a 1000 registros/día sería una plaga.
    const clave = ultimos10Digitos(phone)
    if (clave) {
      const { data } = await supabase
        .from('contacts')
        .select('id, phone')
        .eq('phone_norm', clave)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (data) {
        resolvedContactId = data.id as string
        telefonoDelContacto = (data.phone as string | null) ?? null
      }
    }
  }
  if (resolvedContactId && phone && telefonoDelContacto !== phone) {
    // AUTO-CURACIÓN: el contacto reusado queda con el teléfono RECIÉN tipeado
    // (E.164 del formulario). Sin esto, un contacto viejo guardado sin el 9
    // deja al agente de WhatsApp sin poder encontrarlo cuando el cliente
    // responde — fue exactamente el caso Daniel Lapadula (2026-08-15): tocó
    // "Coordinar por acá" dos veces y nadie le contestó.
    const { error: errTel } = await supabase
      .from('contacts')
      .update({ phone })
      .eq('id', resolvedContactId)
    if (errTel) console.warn('[funnel] no se pudo actualizar el teléfono del contacto', errTel.message)
  }
  // El contacto ya existía: solo así puede tener un proceso abierto.
  const contactoReusado = resolvedContactId
  if (!resolvedContactId) {
    const { data, error } = await supabase
      .from('contacts')
      .insert({ full_name: name, email, phone, origin: map.origin, notes: input.message ?? null })
      .select('id')
      .single()
    if (error) throw error
    resolvedContactId = data.id as string
  }
  // En este punto el contacto siempre existe (reutilizado o recién creado).
  const contactId: string = resolvedContactId

  // 2) ¿Ya tiene un proceso de tasación abierto? Entonces el envío se anota ahí: una
  //    persona, un recorrido, un proceso (crm-un-proceso-por-recorrido, D7). Solo tasación:
  //    la clase gratuita es otro embudo y cada registro es su propio evento.
  if (input.funnel === 'tasacion' && contactoReusado !== null) {
    const reusado = await anotarEnProcesoAbierto(supabase, contactId, input)
    if (reusado) return { contactId, dealId: reusado.id, reusado: { etapa: reusado.stage } }
  }

  // 3) Crear deal (property_address NOT NULL → ubicación capturada o placeholder)
  const placeholder = buildPlaceholderAddress(input.funnel, name)
  const propertyAddress =
    input.funnel === 'tasacion' && input.propertyLocation?.trim()
      ? input.propertyLocation.trim()
      : placeholder
  // tipoCliente Y message se CONCATENAN, no se elige uno: el ternario anterior
  // descartaba `message` en la clase con tipoCliente elegido (el caso normal),
  // y ahí viaja también el aviso de canal degradado del 2026-08-15 — perderlo
  // era perder el único registro del email/teléfono que la persona tipeó mal.
  const dealNotes =
    [
      input.funnel === 'tasacion' ? notaLandingPropietarios(input) : null,
      input.funnel === 'clase' && input.tipoCliente ? `Tipo de cliente: ${input.tipoCliente}` : null,
      input.message?.trim() || null,
    ]
      .filter(Boolean)
      .join('\n\n') || undefined

  // Columnas meta_* (+ origin_metadata) derivadas de la atribución de campaña.
  // {} si no hay atribución → el spread no agrega nada y el insert queda
  // idéntico al comportamiento previo.
  const metaCols = attributionToDealColumns(input.attribution)

  const dealId = await createDeal({
    contact_id: contactId,
    property_address: propertyAddress,
    origin: map.origin,
    stage: map.stage,
    notes: dealNotes,
    // Se manda solo si vino: un undefined dejaría la columna en null igual, pero
    // así el insert queda idéntico al de antes cuando no hay experimento.
    ...(input.landingVariant ? { landing_variant: input.landingVariant } : {}),
    // Solo si vinieron (landing de propietarios): el insert de /tasacion-directa queda igual.
    ...(input.funnel === 'tasacion' && input.neighborhood?.trim()
      ? { neighborhood: input.neighborhood.trim() }
      : {}),
    ...(input.funnel === 'tasacion' && input.rooms ? { rooms: input.rooms } : {}),
    ...metaCols,
  }, null) // el embudo es el sistema: sin autor (crm-linea-de-tiempo D1)

  return { contactId, dealId }
}

/**
 * Busca el proceso de tasación abierto del contacto y, si hay uno compatible, le anota el
 * reenvío: una nota automática en la línea de tiempo, el mensaje sumado a las notas del
 * proceso, y la dirección si el proceso solo tenía la de relleno. Devuelve el proceso, o
 * null si hay que crear uno nuevo.
 *
 * Si la búsqueda falla se crea un proceso nuevo, como antes: un duplicado se unifica
 * después, una persona que se registró y no quedó en ningún lado no se recupera.
 */
async function anotarEnProcesoAbierto(
  supabase: ReturnType<typeof admin>,
  contactId: string,
  input: FunnelLeadInput,
): Promise<ProcesoCandidato | null> {
  const { data, error } = await supabase
    .from('deals')
    .select('*')
    .eq('contact_id', contactId)
    .in('stage', ETAPAS_ABIERTAS as unknown as string[])
  if (error) {
    console.warn('[funnel] no se pudo buscar el proceso abierto; se crea uno nuevo', error.message)
    return null
  }
  const filas = (data ?? []) as (ProcesoCandidato & Record<string, unknown> & { notes: string | null })[]
  const elegido = elegirProcesoAbierto(filas, input.propertyLocation)
  if (!elegido) return null
  const fila = filas.find((f) => f.id === elegido.id)!

  const nota = notaDeReenvio(new Date(), { ubicacion: input.propertyLocation, mensaje: input.message })
  const cambios: Record<string, unknown> = {
    notes: [fila.notes?.trim() || null, nota].filter(Boolean).join('\n\n'),
  }
  // La atribución de ESTE registro (anuncio, campaña, versión de la landing) se completa donde el
  // proceso no la tenía: un proceso cargado a mano que después llega por un anuncio no pierde de
  // dónde vino. Lo que ya tenía no se pisa: manda la primera entrada (revisión del PR #133).
  const atribucion: Record<string, unknown> = {
    ...attributionToDealColumns(input.attribution),
    ...(input.landingVariant ? { landing_variant: input.landingVariant } : {}),
  }
  for (const [col, valor] of Object.entries(atribucion)) {
    if (valor != null && fila[col] == null) cambios[col] = valor
  }
  const ubicacion = input.propertyLocation?.trim()
  if (ubicacion && !direccionReal(fila.property_address) && direccionReal(ubicacion)) {
    cambios.property_address = ubicacion
  }
  // Nada de esto puede tumbar el registro: el proceso ya existe y la persona ya quedó en él.
  const { error: errDeal } = await supabase.from('deals').update(cambios).eq('id', elegido.id)
  if (errDeal) console.warn('[funnel] no se pudo anotar el reenvío en el proceso', errDeal.message)
  const { error: errNota } = await supabase.from('contact_activities').insert({
    contact_id: contactId,
    deal_id: elegido.id,
    kind: 'note',
    body: nota,
    created_by: null,
    automatic: true,
  })
  if (errNota) console.warn('[funnel] no se pudo dejar la nota del reenvío', errNota.message)
  return elegido
}
