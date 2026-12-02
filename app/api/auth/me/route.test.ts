// /api/auth/me usa getUser (huecos-accesos-y-reporte, auditoría 1).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { estado } = vi.hoisted(() => ({ estado: { u: null as unknown } }))
vi.mock('@/lib/auth/get-user', () => ({ getUser: vi.fn(async () => estado.u) }))

import { GET } from './route'

beforeEach(() => { estado.u = null })

describe('GET /api/auth/me', () => {
  it('sin usuario (sin sesión o dado de baja): 401', async () => {
    expect((await GET()).status).toBe(401)
  })
  it('devuelve el perfil que resolvió getUser (el mirado, si hay "ver como")', async () => {
    estado.u = { id: 'a1', email: 'a@x', profile: { id: 'a1', role: 'asesor', full_name: 'Tomás', is_active: true }, _impersonatedBy: 'admin1' }
    const r = await GET()
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ id: 'a1', role: 'asesor', full_name: 'Tomás' })
  })
})
