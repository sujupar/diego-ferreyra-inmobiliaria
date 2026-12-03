import 'server-only'
/** Lecturas y escrituras de Limpieza (crm-limpieza, D4). Service role: la barrera es quién llama. */
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { rpcPaginado } from './rpc-paginado'
import { enArgentina } from '@/lib/crm/horario-laboral'
import { ACCIONES_DE, REVISADO_DIAS, clasificar, type Accion, type FilaLimpieza, type ProcesoLimpieza } from '@/lib/crm/limpieza'

// Cliente sin tipar: `types/database.types.ts` no conoce `crm_limpieza`.
function sb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

export interface TandaLimpieza {
  lote: string
  accion: Accion
  cuantos: number
  motivo: string | null
  autor: string | null
  creadoEn: string
}
export interface DatosLimpieza {
  filas: FilaLimpieza[]
  tandas: TandaLimpieza[]
}

const PAGINA = 1000
type Pedido = { range(a: number, b: number): PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> }

/** De a 1000: la API corta ahí sin avisar. `pedir` trae un orden fijo. */
async function todas<T>(que: string, pedir: () => Pedido): Promise<T[]> {
  const r: T[] = []
  for (let a = 0; ; a += PAGINA) {
    const { data, error } = await pedir().range(a, a + PAGINA - 1)
    if (error) throw new Error(`limpieza (${que}): ${error.message}`)
    r.push(...((data ?? []) as T[]))
    if ((data ?? []).length < PAGINA) return r
  }
}

const COLS =
  'id, stage, scheduled_date, origin, assigned_to, created_at, stage_changed_at, property_address, neighborhood, tags, ' +
  'appraisal_id, ghl_opportunity_id, contact_id, contacto:contact_id(full_name, email, phone_norm)'

export async function cargarLimpieza(ahora: Date): Promise<DatosLimpieza> {
  const db = sb()
  const hoy = enArgentina(ahora).fecha
  type Marca = { lote: string; deal_id: string; accion: Accion; motivo: string | null; autor: string | null; creado_en: string }
  const [procesos, tareas, marcas, perfiles] = await Promise.all([
    todas<ProcesoLimpieza>('procesos', () => db.from('deals').select(COLS).order('id')),
    todas<{ deal_id: string | null }>('tareas', () =>
      db.from('tasks').select('deal_id').eq('status', 'pending').gte('due_date', hoy).not('deal_id', 'is', null).order('id')),
    todas<Marca>('registro', () => db.from('crm_limpieza').select('lote, deal_id, accion, motivo, autor, creado_en').is('deshecho_en', null).order('creado_en', { ascending: false }).order('id')),
    todas<{ id: string; full_name: string | null }>('perfiles', () => db.from('profiles').select('id, full_name').order('id')),
  ])
  const contactos = [...new Set(procesos.map((p) => p.contact_id).filter((x): x is string => !!x))]
  const u = await rpcPaginado<{ contacto_id: string; actividad_at: string | null; visita_at: string | null }>(
    db as unknown as Parameters<typeof rpcPaginado>[0], 'crm_ultimos_contactos', { p_contactos: contactos }, ['contacto_id'],
  )
  // Sin el último contacto no se puede decir que algo está quieto: mejor el error.
  if (u.error || u.truncado) throw new Error(`limpieza (último contacto): ${u.error ?? 'tope de filas'}`)
  const ultimos = new Map<string, string>()
  for (const f of u.filas) {
    const t = [f.actividad_at, f.visita_at].filter((x): x is string => !!x).sort((a, b) => Date.parse(b) - Date.parse(a))[0]
    if (t) ultimos.set(f.contacto_id, t)
  }
  const nombres = new Map(perfiles.map((p) => [p.id, p.full_name?.trim() || 'Sin nombre']))
  const limite = ahora.getTime() - REVISADO_DIAS * 86_400_000
  const filas = clasificar(procesos, {
    ultimos,
    nombres,
    conTareaFutura: new Set(tareas.map((t) => t.deal_id!)),
    revisados: new Set(marcas.filter((m) => m.accion === 'revisado' && Date.parse(m.creado_en) > limite).map((m) => m.deal_id)),
    noCopias: new Set(marcas.filter((m) => m.accion === 'no_copia').map((m) => m.deal_id)),
  }, ahora)

  const tandas = new Map<string, TandaLimpieza>()
  for (const m of marcas) {
    const t = tandas.get(m.lote)
    if (t) t.cuantos++
    else tandas.set(m.lote, { lote: m.lote, accion: m.accion, cuantos: 1, motivo: m.motivo, autor: m.autor ? nombres.get(m.autor) ?? null : null, creadoEn: m.creado_en })
  }
  return { filas, tandas: [...tandas.values()].slice(0, 20) }
}

/**
 * Aplica una acción a esos procesos. Del navegador solo salen los ids: el grupo, el destino y
 * la versión de cada uno se recalculan acá; el que ya no está en su grupo se omite.
 */
export async function aplicarLimpieza(
  p: { accion: Accion; ids: string[]; autorId: string; motivo: string | null; asesorId: string | null; conTarea: boolean },
  ahora: Date,
): Promise<{ lote: string; hechos: number; omitidos: number }> {
  const pedidos = new Set(p.ids)
  const { filas } = await cargarLimpieza(ahora)
  const items = filas
    .filter((f) => pedidos.has(f.id) && ACCIONES_DE[f.grupo].includes(p.accion))
    .map((f) => ({ id: f.id, etapa: f.stage, cambio: f.cambio, destino: f.destino?.id ?? null }))
  const lote = randomUUID()
  let hechos = 0
  if (items.length > 0) {
    const { data, error } = await sb().rpc('crm_limpieza_aplicar', {
      p_lote: lote, p_accion: p.accion, p_items: items, p_autor: p.autorId, p_motivo: p.motivo, p_asesor: p.asesorId, p_tarea: p.conTarea,
    })
    if (error) throw new Error(`crm_limpieza_aplicar: ${error.message}`)
    hechos = Number(data)
  }
  return { lote, hechos, omitidos: pedidos.size - hechos }
}

export async function deshacerLimpieza(lote: string, autorId: string): Promise<{ hechos: number; omitidos: number }> {
  const db = sb()
  const { data, error } = await db.rpc('crm_limpieza_deshacer', { p_lote: lote, p_autor: autorId })
  if (error) throw new Error(`crm_limpieza_deshacer: ${error.message}`)
  const { count, error: e2 } = await db.from('crm_limpieza').select('id', { count: 'exact', head: true }).eq('lote', lote).is('deshecho_en', null)
  if (e2) throw new Error(`crm_limpieza (quedan): ${e2.message}`)
  return { hechos: Number(data), omitidos: count ?? 0 }
}
