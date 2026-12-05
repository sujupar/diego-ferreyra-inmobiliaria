// Revisión de pendientes (crm-revisar-pendientes). Puro: quién entra, qué ve y qué decisiones valen.
import { esUuid } from './id-valido'

export type TipoRevision = 'solicitudes' | 'coordinadas'

export const MOTIVOS_DESCARTE_SOLICITUD = [
  'No responde',
  'No quiere vender por ahora',
  'Ya vendió o tasó con otro',
  'El teléfono o los datos están mal',
] as const

export const MOTIVOS_DESCARTE_COORDINADA = [
  'Canceló y no quiere tasar',
  'No quiere vender por ahora',
  'Ya tasó o vendió con otro',
  'No responde',
] as const

export const MAX_NOTA = 2000

export type Decision =
  | { accion: 'llamar'; fecha: string }
  | { accion: 'descartar'; motivo: string }
  | { accion: 'visita' }
  | { accion: 'entregada' }
  | { accion: 'fecha'; fecha: string; hora: string | null }
  | { accion: 'no_se_hizo' }

const ACCIONES: Record<TipoRevision, readonly Decision['accion'][]> = {
  solicitudes: ['llamar', 'descartar'],
  coordinadas: ['visita', 'entregada', 'fecha', 'no_se_hizo', 'descartar'],
}

/** Las que mueven a una etapa que exige nombre, teléfono y email (regla del 2026-09-18). */
export const EXIGEN_DATOS: readonly Decision['accion'][] = ['visita', 'entregada']

type U = { id: string; profile: { role: string; is_active?: boolean | null } } | null

const ROLES: Record<TipoRevision, readonly string[]> = {
  solicitudes: ['coordinador', 'admin', 'dueno'],
  coordinadas: ['asesor', 'admin', 'dueno'],
}

/** Falla cerrado: rol en la lista y activo. */
export function puedeRevisar(u: U, tipo: TipoRevision): boolean {
  return !!u && u.profile.is_active === true && ROLES[tipo].includes(u.profile.role)
}

/** Dueño y admin ven todas las coordinadas; el asesor solo las suyas. */
export function veTodas(u: U): boolean {
  return !!u && ['admin', 'dueno'].includes(u.profile.role)
}

/**
 * De quién son las coordinadas que se listan: `null` = de todos. El asesor siempre él mismo (un
 * `?asesor=` ajeno se ignora). Dueño y admin: el pedido si es un id, o todas.
 */
export function asesorDeLaLista(u: U, pedido: string | null | undefined): string | null {
  if (!u) return null
  if (!veTodas(u)) return u.id
  return pedido && esUuid(pedido) ? pedido : null
}

export function leerTipo(v: unknown): TipoRevision | null {
  return v === 'solicitudes' || v === 'coordinadas' ? v : null
}

const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/

function fechaValida(s: string): boolean {
  if (!RE_FECHA.test(s)) return false
  const d = new Date(`${s}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/** Suma días a una fecha `YYYY-MM-DD` (calendario, sin husos). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export type Leido<T> = { ok: true; valor: T } | { ok: false; error: string }

/** Valida la decisión del cuerpo. `hoy` = fecha de Argentina. */
export function leerDecision(body: unknown, tipo: TipoRevision, hoy: string): Leido<Decision> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const accion = b.accion as Decision['accion']
  if (!ACCIONES[tipo].includes(accion)) return { ok: false, error: 'Elegí qué pasó con este proceso.' }
  if (accion === 'descartar') {
    const motivo = typeof b.motivo === 'string' ? b.motivo.trim().slice(0, 300) : ''
    return motivo ? { ok: true, valor: { accion, motivo } } : { ok: false, error: 'Escribí por qué se descarta.' }
  }
  if (accion === 'llamar') {
    const fecha = typeof b.fecha === 'string' && b.fecha ? b.fecha : sumarDias(hoy, 1)
    if (!fechaValida(fecha) || fecha < hoy) return { ok: false, error: 'La fecha de la llamada tiene que ser hoy o más adelante.' }
    if (fecha > sumarDias(hoy, 180)) return { ok: false, error: 'La fecha de la llamada es demasiado lejana.' }
    return { ok: true, valor: { accion, fecha } }
  }
  if (accion === 'fecha') {
    const fecha = typeof b.fecha === 'string' ? b.fecha : ''
    const hora = typeof b.hora === 'string' && b.hora ? b.hora : null
    if (!fechaValida(fecha) || fecha < hoy) return { ok: false, error: 'La nueva fecha tiene que ser hoy o más adelante.' }
    if (fecha > sumarDias(hoy, 180)) return { ok: false, error: 'La nueva fecha es demasiado lejana.' }
    if (hora !== null && !RE_HORA.test(hora)) return { ok: false, error: 'La hora no es válida.' }
    return { ok: true, valor: { accion, fecha, hora } }
  }
  return { ok: true, valor: { accion } as Decision }
}

export function leerNota(body: unknown): Leido<string> {
  const n = (body as { nota?: unknown } | null)?.nota
  if (typeof n !== 'string') return { ok: false, error: 'Falta la nota.' }
  if (n.length > MAX_NOTA) return { ok: false, error: `La nota puede tener hasta ${MAX_NOTA} caracteres.` }
  return { ok: true, valor: n }
}

/** Qué se ve en la tarjeta ya resuelta. */
export function textoDecision(d: Decision, nombreFecha: (f: string) => string): string {
  switch (d.accion) {
    case 'llamar': return `Volver a llamar el ${nombreFecha(d.fecha)}`
    case 'descartar': return `Descartada · ${d.motivo}`
    case 'visita': return 'Pasó a Realizada'
    case 'entregada': return 'Pasó a Entregada'
    case 'fecha': return `Nueva fecha: ${nombreFecha(d.fecha)}${d.hora ? ` a las ${d.hora}` : ''}`
    case 'no_se_hizo': return 'Pasó a No realizada: vuelve a la coordinación'
  }
}

/** El texto con el que la nota acompaña a la decisión (descarte, notas del proceso). */
export function conNota(texto: string, nota: string): string {
  const n = nota.trim()
  return n ? `${texto}. Nota: ${n}` : texto
}

/** ¿Es una prueba de Julián? Nunca se lista (memoria: excluir pruebas de toda métrica). */
export function esPrueba(p: { direccion: string | null; nombre: string | null; email: string | null }): boolean {
  return /^\s*\[TEST/i.test(p.direccion ?? '') || /julian\s+parra/i.test(p.nombre ?? '') || /^contacto\.julianparra@/i.test(p.email ?? '')
}
