// Los dos diagnósticos de conexiones (huecos-accesos-y-reporte, D2): admin y dueño; el resto 403.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { estado } = vi.hoisted(() => ({ estado: { role: 'admin' as string | null } }))
vi.mock('@/lib/auth/get-user', () => ({
  getUser: vi.fn(async () => (estado.role ? { id: 'u1', email: 'a@b.c', profile: { id: 'u1', role: estado.role, is_active: true } } : null)),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }), single: async () => ({ data: null, error: null }) }) }) }) }),
}))
vi.mock('@/lib/portals/credentials', () => ({ resolveCredentials: vi.fn(async () => ({ enabled: false, ap: null })) }))

import { GET as gemini } from './route'
import { GET as argenprop } from '../diag-argenprop/route'

const llamadas = [() => gemini(), () => argenprop(new Request('http://local/api/marketing/diag-argenprop'))]
const red = vi.fn(async () => new Response('{}', { status: 200 }))

beforeEach(() => {
  estado.role = 'admin'
  red.mockClear()
  vi.stubGlobal('fetch', red)
  vi.stubEnv('GEMINI_API_KEY', '')
})

describe('diagnósticos de Gemini y Argenprop', () => {
  it('asesor, coordinación y abogado: 403 sin probar ninguna conexión', async () => {
    for (const rol of ['asesor', 'coordinador', 'abogado']) {
      estado.role = rol
      for (const pedir of llamadas) {
        const r = await pedir()
        expect(r.status).toBe(403)
        expect((await r.json()).error).toBe('No tenés permiso para ver este diagnóstico.')
      }
    }
    expect(red).not.toHaveBeenCalled()
  })
  it('sin sesión: 401', async () => {
    estado.role = null
    for (const pedir of llamadas) expect((await pedir()).status).toBe(401)
  })
  it('admin y dueño pasan', async () => {
    for (const rol of ['admin', 'dueno']) {
      estado.role = rol
      for (const pedir of llamadas) expect((await pedir()).status).toBe(200)
    }
  })
})
