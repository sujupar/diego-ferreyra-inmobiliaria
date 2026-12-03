import { beforeEach, describe, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ user: null as unknown, aplicar: vi.fn(), deshacer: vi.fn(), asignable: true }))
vi.mock('@/lib/auth/get-user', () => ({ getUser: async () => m.user }))
vi.mock('@/lib/supabase/limpieza', () => ({ aplicarLimpieza: m.aplicar, deshacerLimpieza: m.deshacer }))
vi.mock('@/lib/deals/asesor-asignable', () => ({ esAsesorAsignable: async () => m.asignable }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({}) }))
import { NextRequest } from 'next/server'
import { POST } from './route'
import { POST as DESHACER } from './deshacer/route'

const ID = '11111111-1111-4111-8111-111111111111'
const req = (b: unknown) => new NextRequest('http://l/x', { method: 'POST', body: JSON.stringify(b) })
const entra = (role: string, is_active = true) => { m.user = { id: 'yo', profile: { role, is_active } } }
beforeEach(() => {
  entra('dueno'); m.asignable = true
  m.aplicar.mockReset().mockResolvedValue({ lote: ID, hechos: 1, omitidos: 0 })
  m.deshacer.mockReset().mockResolvedValue({ hechos: 1, omitidos: 0 })
})
describe('limpieza por la red', () => {
  it.each(['coordinador', 'asesor', 'abogado', 'agent', 'viewer'])('%s → 403 sin tocar nada', async (r) => {
    entra(r)
    expect((await POST(req({ accion: 'revisado', ids: [ID] }))).status).toBe(403)
    expect((await DESHACER(req({ lote: ID }))).status).toBe(403)
    expect(m.aplicar).not.toHaveBeenCalled()
    expect(m.deshacer).not.toHaveBeenCalled()
  })
  it('sin sesión 401; dueño dado de baja 403', async () => {
    m.user = null
    expect((await POST(req({}))).status).toBe(401)
    entra('dueno', false)
    expect((await POST(req({ accion: 'revisado', ids: [ID] }))).status).toBe(403)
  })
  it.each([
    [{ accion: 'borrar', ids: [ID] }], [{ accion: 'revisado', ids: [] }], [{ accion: 'revisado', ids: ['x'] }],
    [{ accion: 'revisado', ids: [{ a: 1 }] }], [{ accion: 'descartar', ids: [ID], motivo: '  ' }], [{ accion: 'asignar', ids: [ID] }], [null],
  ])('%j → 400', async (b) => {
    expect((await POST(req(b))).status).toBe(400)
    expect(m.aplicar).not.toHaveBeenCalled()
  })
  it('asesor no asignable → 400', async () => {
    m.asignable = false
    expect((await POST(req({ accion: 'asignar', ids: [ID], asesorId: ID }))).status).toBe(400)
  })
  it('la copia lleva siempre su motivo y los ids sin repetir', async () => {
    expect((await POST(req({ accion: 'copia', ids: [ID, ID], motivo: 'otro' }))).status).toBe(200)
    expect(m.aplicar).toHaveBeenCalledWith(expect.objectContaining({ ids: [ID], motivo: expect.stringMatching(/^Repetido/), autorId: 'yo' }), expect.any(Date))
  })
  it('deshacer pide un lote válido', async () => {
    expect((await DESHACER(req({ lote: 'x' }))).status).toBe(400)
    expect((await DESHACER(req({ lote: ID }))).status).toBe(200)
  })
})
