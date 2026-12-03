// Limpieza del CRM (crm-limpieza, design.md D1–D3). Puro: qué procesos están quietos y por qué.
import { direccionReal } from './direccion-real'
import { etapaCRM, type EtapaCRM } from './etapas'
import { diasDeCalendarioEntre, enArgentina, instanteDesdeAR } from './horario-laboral'

export const QUIETO_DIAS = 30
export const REVISADO_DIAS = 60
export const MOTIVOS_DESCARTE = [
  'Importado de GHL, nunca se trabajó acá',
  'No responde hace meses',
  'Ya vendió o tasó con otra inmobiliaria',
] as const
export const MOTIVO_COPIA = 'Repetido: la persona tiene otro proceso'
export const MAX_POR_TANDA = 300

export const ACCIONES = ['descartar', 'copia', 'no_copia', 'revisado', 'asignar'] as const
export type Accion = (typeof ACCIONES)[number]
export type Grupo = 'ghl' | 'copia' | 'frenado'
/** Qué se puede hacer en cada grupo: la pantalla y el servidor usan la misma tabla. */
export const ACCIONES_DE: Record<Grupo, readonly Accion[]> = {
  ghl: ['descartar', 'asignar', 'revisado'],
  copia: ['copia', 'no_copia'],
  frenado: ['asignar', 'descartar', 'revisado'],
}

export interface ProcesoLimpieza {
  id: string
  stage: string
  scheduled_date: string | null
  origin: string | null
  assigned_to: string | null
  created_at: string
  stage_changed_at: string | null
  property_address: string | null
  neighborhood: string | null
  tags: string[] | null
  appraisal_id: string | null
  ghl_opportunity_id: string | null
  contact_id: string | null
  contacto: { full_name: string | null; email: string | null; phone_norm: string | null } | null
}

export interface FilaLimpieza {
  id: string
  contactoId: string | null
  grupo: Grupo
  nombre: string
  direccion: string
  etapa: EtapaCRM
  dias: number
  ultimoContacto: string | null
  asesor: string | null // nombre
  sinAsesor: boolean
  /** No se elige en bloque (D3). */
  dudoso: string | null
  /** Solo copias: el proceso que queda. */
  destino: { id: string; stage: string; etapa: EtapaCRM; direccion: string; asesor: string | null; masAvanzado: boolean } | null
  /** Para que el servidor compruebe que no cambió; no se muestra. */
  stage: string
  cambio: string | null
  dia: string | null
}

export interface Insumos {
  ultimos: ReadonlyMap<string, string> // contacto → último contacto
  /** Contactos con una llamada o WhatsApp registrado. Una visita no cuenta: la importación de GHL las trajo con fecha propia. */
  llamados: ReadonlySet<string>
  conTareaFutura: ReadonlySet<string>
  /** Claves de persona (`c:` contacto, `t:` teléfono) con tarea a futuro, nota o WhatsApp recibido en los últimos 30 días. */
  personasActivas: ReadonlySet<string>
  revisados: ReadonlySet<string>
  noCopias: ReadonlySet<string>
  nombres: ReadonlyMap<string, string>
}

const AVANCE: Record<string, number> = { captured: 8, followup: 7, appraisal_sent: 6, visited: 5, scheduled: 4, not_visited: 3, request: 2, comprador: 1, lost: 0 }
const CERRADAS_O_FUERA = ['captured', 'lost', 'comprador', 'clase_gratuita']
const GENERICAS = new Set(['calle', 'avenida', 'caba', 'buenos', 'aires', 'ciudad', 'capital', 'federal', 'autonoma', 'argentina', 'casa', 'departamento', 'depto', 'provincia', 'general', 'villa', 'parque', 'norte', 'oeste'])

function palabras(...xs: (string | null)[]): Set<string> {
  const s = xs.filter(Boolean).join(' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return new Set(s.split(/[^a-z]+/).filter((p) => p.length >= 4 && !GENERICAS.has(p)))
}

/** Las dos tienen una ubicación de verdad y no comparten ni una palabra: puede ser otra propiedad. */
export function otraDireccion(a: Pick<ProcesoLimpieza, 'property_address' | 'neighborhood'>, b: Pick<ProcesoLimpieza, 'property_address' | 'neighborhood'>): boolean {
  const x = palabras(direccionReal(a.property_address ?? ''), a.neighborhood)
  const y = palabras(direccionReal(b.property_address ?? ''), b.neighborhood)
  if (x.size === 0 || y.size === 0) return false
  return ![...x].some((p) => y.has(p))
}

function clavesDe(p: ProcesoLimpieza): string[] {
  const c = p.contacto
  return [
    p.contact_id ? `c:${p.contact_id}` : '',
    c?.phone_norm?.trim() ? `t:${c.phone_norm.trim()}` : '',
    c?.email?.trim() ? `e:${c.email.trim().toLowerCase()}` : '',
  ].filter(Boolean)
}

export function clasificar(procesos: readonly ProcesoLimpieza[], i: Insumos, ahora: Date): FilaLimpieza[] {
  const hoy = enArgentina(ahora).fecha
  const porClave = new Map<string, ProcesoLimpieza[]>()
  for (const p of procesos) for (const k of clavesDe(p)) porClave.set(k, [...(porClave.get(k) ?? []), p])

  const filas: FilaLimpieza[] = []
  for (const p of procesos) {
    if (CERRADAS_O_FUERA.includes(p.stage) || (p.tags ?? []).includes('colega')) continue
    if (i.revisados.has(p.id) || i.conTareaFutura.has(p.id)) continue
    if (p.scheduled_date && p.scheduled_date >= hoy) continue
    const claves = clavesDe(p)
    if (claves.some((k) => i.personasActivas.has(k))) continue
    // El último contacto de la PERSONA: puede estar cargado en un contacto repetido.
    const contactos = new Set(claves.flatMap((k) => porClave.get(k) ?? []).map((o) => o.contact_id))
    const ultimo = [...contactos].map((c) => (c ? i.ultimos.get(c) : undefined)).filter((x): x is string => !!x).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null
    const tasacion = p.scheduled_date ? instanteDesdeAR(p.scheduled_date, '12:00').toISOString() : null
    const movimiento = Math.max(...[p.created_at, p.stage_changed_at, ultimo, tasacion].map((x) => (x ? Date.parse(x) : 0)).filter((n) => !Number.isNaN(n)))
    const dias = diasDeCalendarioEntre(new Date(movimiento), ahora)
    if (dias <= QUIETO_DIAS) continue

    const destino = p.stage === 'request' && !i.noCopias.has(p.id) ? elegirDestino(p, porClave) : null
    const grupo: Grupo = destino ? 'copia' : p.ghl_opportunity_id || (p.origin === 'historico' && p.created_at < '2026-06-01') ? 'ghl' : 'frenado'
    const dudoso = destino
      ? otraDireccion(p, destino) ? 'Puede ser otra propiedad: mirar' : destino.stage === 'lost' ? 'El otro proceso está descartado: mirar' : null
      : grupo === 'ghl' && p.appraisal_id ? 'Tiene una tasación hecha: mirar antes' : grupo === 'ghl' && [...contactos].some((c) => c && i.llamados.has(c)) ? 'Tiene contactos registrados: mirar antes' : null
    filas.push({
      id: p.id,
      contactoId: p.contact_id,
      grupo,
      nombre: p.contacto?.full_name?.trim() || 'Sin nombre',
      direccion: direccionReal(p.property_address ?? '') || (p.neighborhood ?? ''),
      etapa: etapaCRM(p),
      dias,
      ultimoContacto: ultimo,
      asesor: p.assigned_to ? i.nombres.get(p.assigned_to) ?? 'Asesor' : null,
      sinAsesor: !p.assigned_to,
      dudoso,
      destino: destino && {
        id: destino.id,
        stage: destino.stage,
        etapa: etapaCRM(destino),
        direccion: direccionReal(destino.property_address ?? '') || (destino.neighborhood ?? ''),
        asesor: destino.assigned_to ? i.nombres.get(destino.assigned_to) ?? null : null,
        masAvanzado: destino.stage !== 'request',
      },
      stage: p.stage,
      cambio: p.stage_changed_at,
      dia: p.scheduled_date,
    })
  }
  return filas.sort((a, b) => b.dias - a.dias || a.id.localeCompare(b.id))
}

/** El proceso que queda: el más avanzado de los más nuevos de esa persona; a igualdad, el más nuevo. */
function elegirDestino(p: ProcesoLimpieza, porClave: ReadonlyMap<string, ProcesoLimpieza[]>): ProcesoLimpieza | null {
  const otros = new Map<string, ProcesoLimpieza>()
  for (const k of clavesDe(p)) {
    for (const o of porClave.get(k) ?? []) {
      if (o.id === p.id || o.stage === 'clase_gratuita' || o.stage === 'comprador') continue
      if (o.stage === 'request' ? o.created_at > p.created_at : o.created_at >= p.created_at) otros.set(o.id, o)
    }
  }
  return [...otros.values()].sort((a, b) => (AVANCE[b.stage] ?? 0) - (AVANCE[a.stage] ?? 0) || b.created_at.localeCompare(a.created_at))[0] ?? null
}
