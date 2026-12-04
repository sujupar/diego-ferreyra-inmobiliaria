import { beforeEach, describe, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ user: null as unknown, resolver: vi.fn(), buscar: vi.fn() }))
vi.mock('@/lib/auth/get-user', () => ({ getUser: async () => m.user }))
vi.mock('@/lib/supabase/completar-clientes', () => ({ resolver: m.resolver, buscarContactos: m.buscar }))
import { NextRequest } from 'next/server'
import { POST } from './[id]/route'
import { GET } from './buscar/route'
const ID = '11111111-1111-4111-8111-111111111111'
const post = (b: unknown, id = ID) => POST(new NextRequest('http://l/x', { method: 'POST', body: JSON.stringify(b) }), { params: Promise.resolve({ id }) })
beforeEach(() => { m.user = { id: 'yo', profile: { role: 'dueno', is_active: true } }; m.resolver.mockReset().mockResolvedValue({ ok: true, avisos: [] }); m.buscar.mockReset().mockResolvedValue([]) })
describe('completar clientes por la red', () => {
  it.each(['coordinador', 'asesor', 'abogado'])('%s → 403', async (role) => {
    m.user = { id: 'x', profile: { role, is_active: true } }
    expect((await post({ modo: 'sin_cliente' })).status).toBe(403)
    expect((await GET(new NextRequest('http://l/x?q=ana'))).status).toBe(403)
    expect(m.resolver).not.toHaveBeenCalled()
  })
  it('valida antes de escribir', async () => {
    expect((await post({ modo: 'existente' })).status).toBe(400)
    expect((await post({ modo: 'sin_cliente' }, 'x')).status).toBe(404)
    expect(m.resolver).not.toHaveBeenCalled()
  })
  it('resuelve a nombre de quien pide; un 409 se pasa tal cual', async () => {
    expect((await post({ modo: 'sin_cliente' })).status).toBe(200)
    expect(m.resolver).toHaveBeenCalledWith(ID, { modo: 'sin_cliente' }, 'yo')
    m.resolver.mockResolvedValue({ ok: false, status: 409, error: 'ya' })
    expect((await post({ modo: 'sin_cliente' })).status).toBe(409)
  })
})
