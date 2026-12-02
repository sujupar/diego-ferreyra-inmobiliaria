// Empezar "ver como" exige admin/dueño ACTIVO (huecos-accesos-y-reporte, auditoría 2).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { estado } = vi.hoisted(() => ({
  estado: { perfiles: {} as Record<string, { id: string; role: string; is_active: boolean; full_name: string }> },
}))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: 'real' } } }) } }) }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({ select: () => ({ eq: (_c: string, id: string) => ({ single: async () => ({ data: estado.perfiles[id] ?? null }) }) }) }),
  }),
}))

import { POST } from './route'

const pedir = () => POST(new Request('http://local/api/admin/impersonate', { method: 'POST', body: JSON.stringify({ userId: 'a1' }) }) as never)
const p = (id: string, role: string, is_active = true) => ({ id, role, is_active, full_name: id })

beforeEach(() => { estado.perfiles = { a1: p('a1', 'asesor') } })

describe('POST /api/admin/impersonate', () => {
  it('admin activo: empieza', async () => {
    estado.perfiles.real = p('real', 'admin')
    const r = await pedir()
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toContain('impersonate_user_id=a1')
  })
  it('admin dado de baja o asesor: 403 sin cookie', async () => {
    for (const real of [p('real', 'admin', false), p('real', 'asesor')]) {
      estado.perfiles.real = real
      const r = await pedir()
      expect(r.status).toBe(403)
      expect(r.headers.get('set-cookie')).toBeNull()
    }
  })
})
