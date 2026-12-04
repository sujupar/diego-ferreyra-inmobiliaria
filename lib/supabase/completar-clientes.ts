import 'server-only'
/** Lecturas y escrituras de "Completar clientes" (crm-completar-clientes). Service role: la barrera es la ruta. */
import { createClient } from '@supabase/supabase-js'
import { encontrarOCrearContacto } from './contactos'
import { createTask } from './tasks'
import { esAsesorAsignable } from '@/lib/deals/asesor-asignable'
import { direccionReal } from '@/lib/crm/direccion-real'
import { enArgentina } from '@/lib/crm/horario-laboral'
import { MOTIVO_SIN_CLIENTE, type Resolucion } from '@/lib/crm/completar-clientes'
import { validarDatosCliente } from '@/lib/deals/proceso-manual'

function sb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

export interface Pendiente {
  id: string
  direccion: string
  barrio: string | null
  etapa: string
  tasacionId: string
  tasacionTitulo: string | null
  tasacionFecha: string
  cargo: string | null
  asesorSugerido: string | null
}
export interface Asesor { id: string; nombre: string }
export interface ContactoEncontrado { id: string; nombre: string; telefono: string | null; email: string | null }

const ABIERTAS = ['request', 'scheduled', 'not_visited', 'visited', 'appraisal_sent', 'followup']

type Fila = {
  id: string; stage: string; property_address: string | null; neighborhood: string | null; appraisal_id: string
  contacto: { phone: string | null; email: string | null } | null
  tasacion: { id: string; property_title: string | null; property_location: string | null; created_at: string; user_id: string | null } | null
}

export async function listarPendientes(): Promise<{ pendientes: Pendiente[]; asesores: Asesor[] }> {
  const db = sb()
  const [{ data, error }, { data: perfiles, error: e2 }] = await Promise.all([
    db.from('deals')
      .select('id, stage, property_address, neighborhood, appraisal_id, contacto:contact_id!inner(phone, email), tasacion:appraisal_id(id, property_title, property_location, created_at, user_id)')
      .in('stage', ABIERTAS).not('appraisal_id', 'is', null).is('contacto.phone', null).is('contacto.email', null)
      .order('created_at').limit(500),
    db.from('profiles').select('id, full_name, role, is_active').order('full_name'),
  ])
  if (error) throw new Error(`listarPendientes: ${error.message}`)
  if (e2) throw new Error(`listarPendientes (perfiles): ${e2.message}`)
  const ps = (perfiles ?? []) as { id: string; full_name: string | null; role: string; is_active: boolean }[]
  const nombre = new Map(ps.map((p) => [p.id, p.full_name?.trim() || 'Sin nombre']))
  const asesores = ps.filter((p) => p.is_active && ['asesor', 'dueno'].includes(p.role)).map((p) => ({ id: p.id, nombre: p.full_name?.trim() || 'Sin nombre' }))
  const asignables = new Set(asesores.map((a) => a.id))
  const pendientes = ((data ?? []) as unknown as Fila[]).filter((f) => f.tasacion).map((f) => ({
    id: f.id,
    direccion: direccionReal(f.property_address ?? '') || f.tasacion!.property_location || f.tasacion!.property_title || 'Sin dirección',
    barrio: f.neighborhood,
    etapa: f.stage,
    tasacionId: f.tasacion!.id,
    tasacionTitulo: f.tasacion!.property_title,
    tasacionFecha: f.tasacion!.created_at,
    cargo: f.tasacion!.user_id ? nombre.get(f.tasacion!.user_id) ?? null : null,
    asesorSugerido: f.tasacion!.user_id && asignables.has(f.tasacion!.user_id) ? f.tasacion!.user_id : null,
  }))
  return { pendientes, asesores }
}

/** Busca personas por nombre, teléfono o email. Comodines escapados (un `%` no trae a todos). */
export async function buscarContactos(q: string): Promise<ContactoEncontrado[]> {
  const t = q.trim().slice(0, 80)
  if (t.length < 2) return []
  // Dos capas de escape: `\\%` para el LIKE y la barra doblada porque PostgREST se come una (CLAUDE.md, TRAMPA 2).
  const p = `"%${t.replace(/[\\%_]/g, '\\\\$&').replace(/"/g, '\\"')}%"`
  const digitos = t.replace(/\D/g, '')
  const condiciones = [`full_name.ilike.${p}`, `email.ilike.${p}`]
  if (digitos.length >= 6) condiciones.push(`phone_norm.like.%${digitos.slice(-10)}%`)
  const { data, error } = await sb().from('contacts').select('id, full_name, phone, email')
    .or(condiciones.join(',')).or('phone.not.is.null,email.not.is.null').order('full_name').limit(8)
  if (error) throw new Error(`buscarContactos: ${error.message}`)
  return ((data ?? []) as { id: string; full_name: string | null; phone: string | null; email: string | null }[])
    .map((c) => ({ id: c.id, nombre: c.full_name?.trim() || 'Sin nombre', telefono: c.phone, email: c.email }))
}

export type Resultado = { ok: true; avisos: string[]; nombre: string | null } | { ok: false; status: number; error: string }

export async function resolver(dealId: string, r: Resolucion, autorId: string): Promise<Resultado> {
  const db = sb()
  const { data, error } = await db.from('deals')
    .select('id, stage, stage_changed_at, scheduled_date, appraisal_id, contact_id, property_address, contacto:contact_id(full_name, phone, email)')
    .eq('id', dealId).maybeSingle()
  if (error) throw new Error(`resolver: ${error.message}`)
  const d = data as unknown as { stage: string; stage_changed_at: string | null; scheduled_date: string | null; appraisal_id: string | null; contact_id: string | null; property_address: string | null; contacto: { full_name: string | null; phone: string | null; email: string | null } | null } | null
  if (!d) return { ok: false, status: 404, error: 'No encontramos este proceso.' }
  if (!ABIERTAS.includes(d.stage) || !d.appraisal_id || d.contacto?.phone || d.contacto?.email) {
    return { ok: false, status: 409, error: 'Este proceso ya se resolvió. Actualizá la página.' }
  }

  if (r.modo === 'sin_cliente' || r.modo === 'descartar') {
    const { data: n, error: e } = await db.rpc('crm_limpieza_aplicar', {
      p_lote: crypto.randomUUID(), p_accion: 'descartar',
      p_items: [{ id: dealId, etapa: d.stage, cambio: d.stage_changed_at, dia: d.scheduled_date }],
      p_autor: autorId, p_motivo: r.modo === 'descartar' ? r.motivo : MOTIVO_SIN_CLIENTE, p_asesor: null, p_tarea: false,
    })
    if (e) throw new Error(`resolver (descartar): ${e.message}`)
    return Number(n) === 1 ? { ok: true, avisos: [], nombre: null } : { ok: false, status: 409, error: 'El proceso cambió. Actualizá la página.' }
  }

  if (!(await esAsesorAsignable(db, r.asesorId))) return { ok: false, status: 400, error: 'Ese asesor no puede tener procesos (tiene que estar activo).' }
  let contactId: string
  if (r.modo === 'existente') {
    const { data: c } = await db.from('contacts').select('id, phone, email').eq('id', r.contactId).maybeSingle()
    const persona = c as { phone: string | null; email: string | null } | null
    // Solo una persona a la que se pueda llamar o escribir: si no, sería otro relleno.
    if (!persona || (!persona.phone?.trim() && !persona.email?.trim())) return { ok: false, status: 404, error: 'No encontramos a esa persona.' }
    contactId = r.contactId
  } else {
    // El nombre no puede ser la dirección: es justo el problema que se está arreglando.
    const v = validarDatosCliente({ nombre: r.nombre, telefono: r.telefono, email: r.email }, d.property_address)
    if (!v.ok) return { ok: false, status: 400, error: v.errores.join(' ') }
    contactId = await encontrarOCrearContacto({ nombre: r.nombre, telefono: r.telefono, email: r.email, origen: null, asesorId: r.asesorId })
  }
  const relleno = d.contact_id !== contactId ? d.contact_id : null
  // Primero el vínculo: si algo de lo que sigue falla, el cliente ya quedó cargado.
  // Solo si nadie lo resolvió en el medio (otra pestaña, otra persona): si no, 409 y no se sigue.
  let cambio = db.from('deals').update({ contact_id: contactId, assigned_to: r.asesorId, updated_at: new Date().toISOString() })
    .eq('id', dealId).eq('stage', d.stage)
  cambio = d.contact_id ? cambio.eq('contact_id', d.contact_id) : cambio.is('contact_id', null)
  const { data: cambiados, error: e1 } = await cambio.select('id')
  if (e1) throw new Error(`resolver (proceso): ${e1.message}`)
  if (!cambiados?.length) return { ok: false, status: 409, error: 'Este proceso ya se resolvió. Actualizá la página.' }
  const avisos: string[] = []
  const paso = async (que: string, f: () => PromiseLike<{ error: { message: string } | null }>) => {
    const { error: e } = await f()
    if (e) { console.error(`completar-clientes: ${que}`, { dealId, e: e.message }); avisos.push(`No se pudo ${que}.`) }
  }
  await paso('ligar la tasación a la persona', () => db.from('appraisals').update({ contact_id: contactId }).eq('id', d.appraisal_id!))
  // `dismissed` y no `completed`: nadie hizo esas llamadas, y las métricas cuentan las completadas.
  await paso('cerrar las tareas "Actualizar contacto"', () => db.from('tasks')
    .update({ status: 'dismissed', completed_at: new Date().toISOString(), completed_by: autorId })
    .eq('deal_id', dealId).eq('type', 'update_contact').eq('status', 'pending'))
  try {
    await createTask({
      type: 'follow_up', title: 'Retomar el contacto: tasación entregada', assigned_to: r.asesorId, deal_id: dealId,
      contact_id: contactId, channel: 'call', due_date: enArgentina(new Date(Date.now() + 86_400_000)).fecha, all_day: true, created_by: autorId,
    })
  } catch (e) {
    console.error('completar-clientes: tarea', { dealId, e })
    avisos.push('No se pudo crear la tarea "Retomar el contacto".')
  }
  if (relleno && /\d/.test(d.contacto?.full_name ?? '')) await borrarRelleno(db, relleno)
  const { data: quien } = await db.from('contacts').select('full_name').eq('id', contactId).maybeSingle()
  return { ok: true, avisos, nombre: (quien as { full_name: string | null } | null)?.full_name ?? null }
}

/**
 * Las tablas que guardan algo de una persona y se perderían o quedarían sin dueño al borrarla
 * (todas las FKs a `contacts` el 2026-12-04, menos las de navegación anónima). Con una sola fila
 * en cualquiera, no se borra: era alguien.
 */
const REFERENCIAS = ['deals', 'contact_activities', 'appraisals', 'scheduled_appraisals', 'properties', 'property_visits',
  'funnel_lead_submissions', 'funnel_meta_audience_members', 'video_bienvenida_enlaces', 'video_view_state']

async function borrarRelleno(db: ReturnType<typeof sb>, id: string) {
  try {
    const cuentas = await Promise.all(REFERENCIAS.map((t) => db.from(t).select('contact_id', { count: 'exact', head: true }).eq('contact_id', id)))
    if (cuentas.some((c) => c.error || (c.count ?? 1) > 0)) return
    const { error } = await db.from('contacts').delete().eq('id', id).is('phone', null).is('email', null)
    if (error) console.error('completar-clientes: no se pudo borrar el relleno', { id, error: error.message })
  } catch (e) {
    console.error('completar-clientes: borrar el relleno', { id, e })
  }
}
