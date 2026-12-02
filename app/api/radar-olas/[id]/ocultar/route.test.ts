import { describe, it, expect, vi, beforeEach } from 'vitest'

const getUser = vi.fn()
vi.mock('@/lib/auth/get-user', () => ({ getUser: () => getUser() }))

let updates: { table: string; patch: Record<string, unknown>; eq: [string, unknown][] }[] = []
let filas: unknown[] = [{ id: 'x' }]
let error: { message: string } | null = null

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => {
      const rec = { table, patch: {} as Record<string, unknown>, eq: [] as [string, unknown][] }
      updates.push(rec)
      const b: Record<string, unknown> = {}
      b.update = (p: Record<string, unknown>) => { rec.patch = p; return b }
      b.eq = (c: string, v: unknown) => { rec.eq.push([c, v]); return b }
      b.select = () => b
      b.then = (res: (v: unknown) => unknown) =>
        Promise.resolve(error ? { data: null, error } : { data: filas, error: null }).then(res)
      return b
    },
  }),
}))

import { POST } from './route'
const ID = '3f2b8c1e-5a4d-4e6f-9b0a-1c2d3e4f5a6b'
const llamar = (id: string) => POST(new Request('http://x'), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  updates = []
  filas = [{ id: ID }]
  error = null
  getUser.mockResolvedValue({ id: 'u1' })
})

describe('POST /api/radar-olas/[id]/ocultar', () => {
  it('401 sin sesión', async () => {
    getUser.mockResolvedValue(null)
    expect((await llamar(ID)).status).toBe(401)
  })
  it('400 si el id no es uuid', async () => {
    expect((await llamar('nada')).status).toBe(400)
    expect(updates).toHaveLength(0)
  })
  it('oculta la ola filtrando por id', async () => {
    const res = await llamar(ID)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(updates[0].table).toBe('radar_olas')
    expect(updates[0].patch.estado).toBe('oculta')
    expect(typeof updates[0].patch.updated_at).toBe('string')
    expect(updates[0].eq).toContainEqual(['id', ID])
  })
  it('404 si no existe', async () => {
    filas = []
    expect((await llamar(ID)).status).toBe(404)
  })
  it('500 con {error} si falla la base', async () => {
    error = { message: 'boom' }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await llamar(ID)
    expect(res.status).toBe(500)
    expect(Object.keys(await res.json())).toEqual(['error'])
  })
})
