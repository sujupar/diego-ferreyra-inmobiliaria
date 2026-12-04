import { describe, expect, it } from 'vitest'
import { leerResolucion } from './completar-clientes'
const A = '11111111-1111-4111-8111-111111111111'
describe('leerResolucion', () => {
  it('sin cliente no pide nada', () => expect(leerResolucion({ modo: 'sin_cliente' }, null)).toEqual({ ok: true, valor: { modo: 'sin_cliente' } }))
  it('existente pide persona y asesor válidos', () => {
    expect(leerResolucion({ modo: 'existente', contactId: A, asesorId: A }, null).ok).toBe(true)
    expect(leerResolucion({ modo: 'existente', contactId: 'x', asesorId: '' }, null)).toEqual({ ok: false, errores: ['Elegí el asesor que lo va a seguir.', 'Elegí a la persona.'] })
  })
  it('nuevo valida los datos como el resto de la plataforma', () => {
    const r = leerResolucion({ modo: 'nuevo', nombre: 'Ana Gómez', telefono: '11 5555 4444', email: 'ANA@x.com', asesorId: A }, null)
    expect(r).toMatchObject({ ok: true, valor: { modo: 'nuevo', nombre: 'Ana Gómez', email: 'ana@x.com', asesorId: A } })
    expect(leerResolucion({ modo: 'nuevo', nombre: '', telefono: '', email: '', asesorId: A }, null).ok).toBe(false)
  })
  it('descartar pide motivo', () => {
    expect(leerResolucion({ modo: 'descartar', motivo: ' No quiere vender ' }, null)).toEqual({ ok: true, valor: { modo: 'descartar', motivo: 'No quiere vender' } })
    expect(leerResolucion({ modo: 'descartar', motivo: '' }, null).ok).toBe(false)
  })
  it('sin modo o cuerpo raro: error', () => {
    for (const b of [null, {}, { modo: 'borrar' }, 'x']) expect(leerResolucion(b, null).ok).toBe(false)
  })
})
