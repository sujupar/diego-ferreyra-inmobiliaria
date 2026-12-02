// "Ver como" (huecos-accesos-y-reporte, D1): quien mira tiene que ser admin/dueño ACTIVO.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { estado } = vi.hoisted(() => ({
  estado: {
    cookie: null as string | null,
    sesion: { id: 'real', email: 'real@x' } as { id: string; email: string } | null,
    perfiles: {} as Record<string, { id: string; role: string; is_active: boolean; email: string }>,
  },
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (estado.cookie ? { value: estado.cookie } : undefined) }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: () => ({}) }))
vi.mock('./sesion', () => ({ leerSesion: async () => estado.sesion }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_c: string, id: string) => ({ single: async () => (estado.perfiles[id] ? { data: estado.perfiles[id], error: null } : { data: null, error: { message: 'no' } }) }),
      }),
    }),
  }),
}))

import { getUser } from './get-user'

const p = (id: string, role: string, is_active = true) => ({ id, role, is_active, email: `${id}@x` })

beforeEach(() => {
  estado.cookie = 'asesor1'
  estado.sesion = { id: 'real', email: 'real@x' }
  estado.perfiles = { asesor1: p('asesor1', 'asesor') }
})

describe('getUser con "ver como"', () => {
  it('admin o dueño activos ven como la otra persona', async () => {
    for (const rol of ['admin', 'dueno']) {
      estado.perfiles.real = p('real', rol)
      const u = await getUser()
      expect(u?.id).toBe('asesor1')
      expect(u?.profile.role).toBe('asesor')
    }
  })
  it('admin dado de baja: no entra, ni como la otra persona ni como sí mismo', async () => {
    estado.perfiles.real = p('real', 'admin', false)
    expect(await getUser()).toBeNull()
  })
  it('un asesor con la cookie guardada entra como sí mismo', async () => {
    estado.perfiles.real = p('real', 'asesor')
    const u = await getUser()
    expect(u?.id).toBe('real')
    expect(u?.profile.role).toBe('asesor')
  })
  it('la persona mirada puede estar inactiva (diagnóstico)', async () => {
    estado.perfiles.real = p('real', 'admin')
    estado.perfiles.asesor1 = p('asesor1', 'asesor', false)
    expect((await getUser())?.id).toBe('asesor1')
  })
})
