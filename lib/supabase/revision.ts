import 'server-only'
/** Lecturas y escrituras de la revisión de pendientes (crm-revisar-pendientes). Service role: la barrera es la ruta. */
import { createClient } from '@supabase/supabase-js'
import { createTask } from './tasks'
import { updateDealSchedule, updateDealStage, type DealStage } from './deals'
import { deshacerLimpieza } from './limpieza'
import { leerDatosDelProceso } from '@/lib/deals/datos-cliente'
import { direccionReal } from '@/lib/crm/direccion-real'
import { enArgentina, instanteDesdeAR } from '@/lib/crm/horario-laboral'
import { INICIO_REGISTRO_CONTACTOS } from '@/lib/crm/ultimo-contacto'
import { conNota, EXIGEN_DATOS, esPrueba, type Decision, type TipoRevision } from '@/lib/crm/revision'
import type { CampoFaltante } from '@/lib/deals/proceso-manual'

function sb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

export interface ItemRevision {
  id: string
  nombre: string | null
  telefono: string | null
  email: string | null
  direccion: string
  barrio: string | null
  tipo: string | null
  ambientes: number | null
  origen: string | null
  entro: string
  dia: string | null // día de la tasación (coordinadas)
  hora: string | null
  asesor: string | null
  mensaje: string | null // notas del proceso (el mensaje del formulario, notas del agente…)
  ultimoWhatsapp: { at: string; entrante: boolean } | null
  nota: string
  decision: Decision | null
  puedeDeshacer: boolean
}

export interface Asesor { id: string; nombre: string }

type Fila = {
  id: string; stage: string; created_at: string; origin: string | null; scheduled_date: string | null; scheduled_time: string | null
  property_address: string | null; neighborhood: string | null; property_type: string | null; rooms: number | null; notes: string | null
  assigned_to: string | null
  contacto: { full_name: string | null; phone: string | null; email: string | null } | null
}

const CAMPOS = 'id, stage, created_at, origin, scheduled_date, scheduled_time, property_address, neighborhood, property_type, rooms, notes, assigned_to, contacto:contact_id(full_name, phone, email)'

const hoyAR = () => enArgentina(new Date()).fecha
const ultimos10 = (t: string | null) => (t ?? '').replace(/\D/g, '').slice(-10)

/** ¿Sigue siendo parte de esa lista? La misma regla al listar y al escribir (D6). */
export function enLaLista(tipo: TipoRevision, f: Pick<Fila, 'stage' | 'scheduled_date' | 'created_at' | 'assigned_to'>, hoy: string, asesor: string | null): boolean {
  if (tipo === 'solicitudes') {
    const solicitud = f.stage === 'request' || (f.stage === 'scheduled' && !f.scheduled_date)
    return solicitud && Date.parse(f.created_at) < instanteDesdeAR(INICIO_REGISTRO_CONTACTOS, '00:00').getTime()
  }
  return f.stage === 'scheduled' && !!f.scheduled_date && f.scheduled_date < hoy && (asesor === null || f.assigned_to === asesor)
}

async function ultimosWhatsapp(db: ReturnType<typeof sb>, telefonos: string[]): Promise<Map<string, { at: string; entrante: boolean }>> {
  const m = new Map<string, { at: string; entrante: boolean }>()
  const sufijos = [...new Set(telefonos.map(ultimos10).filter((s) => s.length === 10))]
  for (let i = 0; i < sufijos.length; i += 40) {
    const parte = sufijos.slice(i, i + 40)
    const { data, error } = await db.from('whatsapp_messages').select('phone_e164, direction, created_at')
      .or(parte.map((s) => `phone_e164.like.%${s}`).join(',')).order('created_at', { ascending: false }).limit(2000)
    if (error) { console.error('[revision] whatsapp', error.message); return m }
    for (const w of (data ?? []) as { phone_e164: string | null; direction: string; created_at: string }[]) {
      const s = ultimos10(w.phone_e164)
      if (!m.has(s)) m.set(s, { at: w.created_at, entrante: w.direction === 'in' })
    }
  }
  return m
}

export async function listar(tipo: TipoRevision, asesor: string | null): Promise<{ items: ItemRevision[]; asesores: Asesor[] }> {
  const db = sb()
  const hoy = hoyAR()
  let consulta = db.from('deals').select(CAMPOS)
  consulta = tipo === 'solicitudes'
    ? consulta.in('stage', ['request', 'scheduled']).lt('created_at', instanteDesdeAR(INICIO_REGISTRO_CONTACTOS, '00:00').toISOString()).order('created_at', { ascending: false })
    : consulta.eq('stage', 'scheduled').not('scheduled_date', 'is', null).lt('scheduled_date', hoy).order('scheduled_date', { ascending: true })
  if (tipo === 'coordinadas' && asesor) consulta = consulta.eq('assigned_to', asesor)
  const [{ data, error }, { data: perfiles, error: e2 }] = await Promise.all([
    consulta.limit(500),
    db.from('profiles').select('id, full_name, role, is_active').order('full_name'),
  ])
  if (error) throw new Error(`revision.listar: ${error.message}`)
  if (e2) throw new Error(`revision.listar (perfiles): ${e2.message}`)
  const filas = ((data ?? []) as unknown as Fila[])
    .filter((f) => enLaLista(tipo, f, hoy, asesor))
    .filter((f) => !esPrueba({ direccion: f.property_address, nombre: f.contacto?.full_name ?? null, email: f.contacto?.email ?? null }))
  const ps = (perfiles ?? []) as { id: string; full_name: string | null; role: string; is_active: boolean }[]
  const nombre = new Map(ps.map((p) => [p.id, p.full_name?.trim() || 'Sin nombre']))
  const asesores = ps.filter((p) => p.is_active && ['asesor', 'dueno'].includes(p.role) && !/julian/i.test(p.full_name ?? ''))
    .map((p) => ({ id: p.id, nombre: p.full_name?.trim() || 'Sin nombre' }))

  const ids = filas.map((f) => f.id)
  const revisiones = new Map<string, { nota: string; decision: Decision | null; lote: string | null }>()
  for (let i = 0; i < ids.length; i += 150) {
    const { data: rs, error: e3 } = await db.from('crm_revision').select('deal_id, nota, decision, lote').in('deal_id', ids.slice(i, i + 150))
    if (e3) throw new Error(`revision.listar (notas): ${e3.message}`)
    for (const r of (rs ?? []) as { deal_id: string; nota: string; decision: Decision | null; lote: string | null }[]) revisiones.set(r.deal_id, r)
  }
  // "Volver a llamar" deja el proceso en Solicitud: ya está revisado, pasa a la cadencia de llamadas.
  const pendientes = filas.filter((f) => revisiones.get(f.id)?.decision?.accion !== 'llamar')
  const wa = await ultimosWhatsapp(db, pendientes.map((f) => f.contacto?.phone ?? '')).catch(() => new Map())

  return {
    asesores,
    items: pendientes.map((f) => {
      const r = revisiones.get(f.id)
      return {
        id: f.id,
        nombre: f.contacto?.full_name?.trim() || null,
        telefono: f.contacto?.phone ?? null,
        email: f.contacto?.email ?? null,
        direccion: direccionReal(f.property_address ?? '') || 'Sin dirección',
        barrio: f.neighborhood,
        tipo: f.property_type,
        ambientes: f.rooms,
        origen: f.origin,
        entro: f.created_at,
        dia: f.scheduled_date,
        hora: f.scheduled_time ? f.scheduled_time.slice(0, 5) : null,
        asesor: f.assigned_to ? nombre.get(f.assigned_to) ?? null : null,
        mensaje: f.notes?.trim() || null,
        ultimoWhatsapp: wa.get(ultimos10(f.contacto?.phone ?? null)) ?? null,
        nota: r?.nota ?? '',
        decision: null, // lo que queda en la lista está pendiente; lo resuelto va en `resueltos`
        puedeDeshacer: false,
      }
    }),
  }
}

/** La lista de lo ya resuelto en esta revisión, para verlo y deshacer un descarte. */
export async function resueltos(tipo: TipoRevision, asesor: string | null): Promise<ItemRevision[]> {
  const db = sb()
  const { data, error } = await db.from('crm_revision').select('deal_id, nota, decision, lote, actualizado_en')
    .not('decision', 'is', null).eq('decision->>tipo', tipo).order('actualizado_en', { ascending: false }).limit(300)
  if (error) throw new Error(`revision.resueltos: ${error.message}`)
  const rs = (data ?? []) as { deal_id: string; nota: string; decision: Decision & { tipo: string; asesor: string | null }; lote: string | null }[]
  const visibles = asesor ? rs.filter((r) => r.decision.asesor === asesor) : rs
  if (visibles.length === 0) return []
  const { data: ds, error: e2 } = await db.from('deals').select(CAMPOS).in('id', visibles.map((r) => r.deal_id))
  if (e2) throw new Error(`revision.resueltos (procesos): ${e2.message}`)
  const porId = new Map(((ds ?? []) as unknown as Fila[]).map((f) => [f.id, f]))
  return visibles.flatMap((r) => {
    const f = porId.get(r.deal_id)
    if (!f) return []
    return [{
      id: f.id, nombre: f.contacto?.full_name?.trim() || null, telefono: f.contacto?.phone ?? null, email: f.contacto?.email ?? null,
      direccion: direccionReal(f.property_address ?? '') || 'Sin dirección', barrio: f.neighborhood, tipo: f.property_type, ambientes: f.rooms,
      origen: f.origin, entro: f.created_at, dia: f.scheduled_date, hora: f.scheduled_time?.slice(0, 5) ?? null, asesor: null,
      mensaje: null, ultimoWhatsapp: null, nota: (r.decision as { nota?: string }).nota ?? r.nota, decision: r.decision,
      puedeDeshacer: r.decision.accion === 'descartar' && !!r.lote && f.stage === 'lost',
    }]
  })
}

/** Lee el proceso y confirma que el usuario puede tocarlo dentro de esa lista. */
async function leer(db: ReturnType<typeof sb>, dealId: string): Promise<(Fila & { stage_changed_at: string | null; contact_id: string | null }) | null> {
  const { data, error } = await db.from('deals').select(`${CAMPOS}, stage_changed_at, contact_id`).eq('id', dealId).maybeSingle()
  if (error) throw new Error(`revision.leer: ${error.message}`)
  return data as unknown as (Fila & { stage_changed_at: string | null; contact_id: string | null }) | null
}

export type Resultado =
  | { ok: true; avisos: string[] }
  | { ok: false; status: number; error: string; faltan?: CampoFaltante[] }

/** Guarda la nota (autoguardado). `asesor`: el dueño de la lista; `null` = dueño o admin, puede todos. */
export async function guardarNota(tipo: TipoRevision, dealId: string, nota: string, autorId: string, asesor: string | null): Promise<Resultado> {
  const db = sb()
  const d = await leer(db, dealId)
  if (!d) return { ok: false, status: 404, error: 'No encontramos este proceso.' }
  if (tipo === 'coordinadas' && asesor && d.assigned_to !== asesor) return { ok: false, status: 403, error: 'Este proceso no es tuyo.' }
  if (!enLaLista(tipo, d, hoyAR(), null)) return { ok: false, status: 409, error: 'Este proceso ya no está en la lista. Actualizá la página.' }
  const { error } = await db.from('crm_revision').upsert({ deal_id: dealId, nota, autor: autorId, actualizado_en: new Date().toISOString() }, { onConflict: 'deal_id' })
  if (error) throw new Error(`revision.guardarNota: ${error.message}`)
  return { ok: true, avisos: [] }
}

export async function decidir(tipo: TipoRevision, dealId: string, dec: Decision, autorId: string, asesor: string | null, notaEnviada?: string): Promise<Resultado> {
  const db = sb()
  const hoy = hoyAR()
  const d = await leer(db, dealId)
  if (!d) return { ok: false, status: 404, error: 'No encontramos este proceso.' }
  if (tipo === 'coordinadas' && asesor && d.assigned_to !== asesor) return { ok: false, status: 403, error: 'Este proceso no es tuyo.' }
  if (!enLaLista(tipo, d, hoy, null)) return { ok: false, status: 409, error: 'El proceso cambió (alguien ya lo movió). Actualizá la página.' }
  const { data: rev } = await db.from('crm_revision').select('nota').eq('deal_id', dealId).maybeSingle()
  // La nota llega con la decisión (lo que la persona ve en pantalla); si no, la guardada.
  const nota = typeof notaEnviada === 'string' ? notaEnviada : (rev as { nota: string } | null)?.nota ?? ''

  if (EXIGEN_DATOS.includes(dec.accion)) {
    const datos = await leerDatosDelProceso(dealId)
    if (datos && datos.faltan.length > 0) return { ok: false, status: 422, error: 'Faltan datos del cliente.', faltan: datos.faltan }
  }

  const avisos: string[] = []
  let lote: string | null = null
  // Antes de cualquier escritura se confirma que sigue igual (otra pestaña, otra persona).
  const sigueIgual = async () => {
    const otra = await leer(db, dealId)
    return !!otra && otra.stage === d.stage && otra.scheduled_date === d.scheduled_date && otra.stage_changed_at === d.stage_changed_at
  }

  switch (dec.accion) {
    case 'descartar': {
      lote = crypto.randomUUID()
      const origen = tipo === 'solicitudes' ? 'Revisión de solicitudes' : 'Resultado de la tasación'
      const { data: n, error } = await db.rpc('crm_limpieza_aplicar', {
        p_lote: lote, p_accion: 'descartar',
        p_items: [{ id: dealId, etapa: d.stage, cambio: d.stage_changed_at, dia: d.scheduled_date }],
        p_autor: autorId, p_motivo: conNota(`${dec.motivo} (${origen})`, nota), p_asesor: null, p_tarea: false,
      })
      if (error) throw new Error(`revision.descartar: ${error.message}`)
      if (Number(n) !== 1) return { ok: false, status: 409, error: 'El proceso cambió. Actualizá la página.' }
      break
    }
    case 'llamar': {
      if (!(await sigueIgual())) return { ok: false, status: 409, error: 'El proceso cambió. Actualizá la página.' }
      // Reserva atómica: dos envíos (dos pestañas, un reintento) no crean dos tareas. Solo el que marca la fila pasa.
      const { error: eF } = await db.from('crm_revision').upsert({ deal_id: dealId, autor: autorId }, { onConflict: 'deal_id', ignoreDuplicates: true })
      if (eF) throw new Error(`revision.reservar: ${eF.message}`)
      const { data: reservada, error: eR } = await db.from('crm_revision')
        .update({ decision: { ...dec, tipo, asesor: d.assigned_to, nota }, nota: '', autor: autorId, actualizado_en: new Date().toISOString() })
        .eq('deal_id', dealId).or('decision.is.null,decision->>accion.neq.llamar').select('deal_id')
      if (eR) throw new Error(`revision.reservar: ${eR.message}`)
      if (!reservada?.length) return { ok: false, status: 409, error: 'Esta solicitud ya se revisó. Actualizá la página.' }
      try {
        await createTask({
          type: 'follow_up', title: `Volver a llamar: ${d.contacto?.full_name?.trim() || direccionReal(d.property_address ?? '') || 'solicitud'}`,
          description: nota.trim() || null, assigned_to: autorId, deal_id: dealId, contact_id: d.contact_id,
          channel: 'call', due_date: dec.fecha, all_day: true, created_by: autorId,
        })
      } catch (e) {
        await db.from('crm_revision').update({ decision: null, nota }).eq('deal_id', dealId)
        throw e
      }
      // Las tareas de entrada viejas ("Actualizar contacto", de antes del registro) las reemplaza la llamada
      // con fecha: si no, quedan dos pendientes por persona. `dismissed`: nadie hizo esas llamadas.
      const { error: eT } = await db.from('tasks')
        .update({ status: 'dismissed', completed_at: new Date().toISOString(), completed_by: autorId })
        .eq('deal_id', dealId).eq('status', 'pending').in('type', ['update_contact', 'new_assignment'])
      if (eT) { console.error('[revision] tareas viejas', eT.message); avisos.push('No se pudieron cerrar las tareas viejas de este proceso.') }
      // Que Limpieza no la vuelva a mostrar como frenada por 60 días.
      const { error } = await db.rpc('crm_limpieza_aplicar', {
        p_lote: crypto.randomUUID(), p_accion: 'revisado',
        p_items: [{ id: dealId, etapa: d.stage, cambio: d.stage_changed_at, dia: d.scheduled_date }],
        p_autor: autorId, p_motivo: 'Revisión de solicitudes: sigue interesada', p_asesor: null, p_tarea: false,
      })
      if (error) { console.error('[revision] revisado', error.message); avisos.push('No se pudo marcar como revisada en Limpieza.') }
      return { ok: true, avisos }
    }
    case 'visita':
    case 'entregada':
    case 'no_se_hizo': {
      if (!(await sigueIgual())) return { ok: false, status: 409, error: 'El proceso cambió. Actualizá la página.' }
      const etapa: DealStage = dec.accion === 'visita' ? 'visited' : dec.accion === 'entregada' ? 'appraisal_sent' : 'not_visited'
      const texto = conNota(`Resultado de la tasación del ${d.scheduled_date}: ${dec.accion === 'visita' ? 'se hizo la visita' : dec.accion === 'entregada' ? 'ya se entregó la tasación' : 'no se hizo'}`, nota)
      const notas = d.notes?.trim() ? `${d.notes}\n\n${texto}` : texto
      // Sin emails (D5): es una carga atrasada.
      await updateDealStage(dealId, etapa, { autorId, notes: notas })
      break
    }
    case 'fecha': {
      if (!(await sigueIgual())) return { ok: false, status: 409, error: 'El proceso cambió. Actualizá la página.' }
      await updateDealSchedule(dealId, { scheduled_date: dec.fecha, scheduled_time: dec.hora }, autorId)
      if (nota.trim()) {
        const notas = d.notes?.trim() ? `${d.notes}\n\n${conNota(`Nueva fecha de tasación: ${dec.fecha}`, nota)}` : conNota(`Nueva fecha de tasación: ${dec.fecha}`, nota)
        const { error } = await db.from('deals').update({ notes: notas }).eq('id', dealId)
        if (error) avisos.push('No se pudo guardar la nota en el proceso.')
      }
      break
    }
  }

  const { error } = await db.from('crm_revision').upsert({
    // La nota ya se usó: queda en la decisión y la fila vuelve a vacío, así no se pega dos veces si el proceso vuelve.
    deal_id: dealId, nota: '', decision: { ...dec, tipo, asesor: d.assigned_to, nota }, lote, autor: autorId, actualizado_en: new Date().toISOString(),
  }, { onConflict: 'deal_id' })
  if (error) { console.error('[revision] guardar decisión', error.message); avisos.push('Se aplicó, pero no quedó anotado en la lista de resueltos.') }
  return { ok: true, avisos }
}

export async function deshacer(tipo: TipoRevision, dealId: string, autorId: string, asesor: string | null): Promise<Resultado> {
  const db = sb()
  const { data, error } = await db.from('crm_revision').select('decision, lote').eq('deal_id', dealId).maybeSingle()
  if (error) throw new Error(`revision.deshacer: ${error.message}`)
  const r = data as { decision: (Decision & { tipo: string; asesor: string | null }) | null; lote: string | null } | null
  if (!r?.decision || r.decision.tipo !== tipo || r.decision.accion !== 'descartar' || !r.lote) return { ok: false, status: 409, error: 'No hay un descarte para deshacer.' }
  if (tipo === 'coordinadas' && asesor && r.decision.asesor !== asesor) return { ok: false, status: 403, error: 'Este proceso no es tuyo.' }
  const { hechos } = await deshacerLimpieza(r.lote, autorId)
  if (hechos !== 1) return { ok: false, status: 409, error: 'No se pudo deshacer: el proceso cambió después del descarte.' }
  const { error: e2 } = await db.from('crm_revision').update({ decision: null, lote: null, actualizado_en: new Date().toISOString() }).eq('deal_id', dealId)
  if (e2) console.error('[revision] deshacer', e2.message)
  return { ok: true, avisos: [] }
}
