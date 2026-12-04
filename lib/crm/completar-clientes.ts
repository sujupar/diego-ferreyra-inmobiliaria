// Completar el cliente de tasaciones sin cliente (crm-completar-clientes). Puro.
import { validarDatosCliente } from '@/lib/deals/proceso-manual'
import { esUuid } from './id-valido'

export const MOTIVO_SIN_CLIENTE = 'Tasación sin cliente'

export type Resolucion =
  | { modo: 'existente'; contactId: string; asesorId: string }
  | { modo: 'nuevo'; nombre: string; telefono: string; email: string; asesorId: string }
  | { modo: 'sin_cliente' }

/** Lee y valida el cuerpo del pedido: o la resolución, o los errores para mostrar. */
export function leerResolucion(b: unknown, direccion: string | null): { ok: true; valor: Resolucion } | { ok: false; errores: string[] } {
  const o = (typeof b === 'object' && b !== null ? b : {}) as Record<string, unknown>
  if (o.modo === 'sin_cliente') return { ok: true, valor: { modo: 'sin_cliente' } }
  const asesorId = typeof o.asesorId === 'string' && esUuid(o.asesorId) ? o.asesorId : ''
  const errores = asesorId ? [] : ['Elegí el asesor que lo va a seguir.']
  if (o.modo === 'existente') {
    const contactId = typeof o.contactId === 'string' && esUuid(o.contactId) ? o.contactId : ''
    if (!contactId) errores.push('Elegí a la persona.')
    return errores.length ? { ok: false, errores } : { ok: true, valor: { modo: 'existente', contactId, asesorId } }
  }
  if (o.modo === 'nuevo') {
    const c = validarDatosCliente({ nombre: o.nombre as string, telefono: o.telefono as string, email: o.email as string }, direccion)
    if (!c.ok) errores.push(...c.errores)
    return !c.ok || errores.length ? { ok: false, errores } : { ok: true, valor: { modo: 'nuevo', ...c.valor, asesorId } }
  }
  return { ok: false, errores: ['Elegí qué hacer con este proceso.'] }
}
