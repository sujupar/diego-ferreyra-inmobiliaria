/** POST /api/deals no abre otro proceso si la persona ya tiene una solicitud (crm-coordinar-sin-copias). */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({
  usuario: { id: 'coord-1', profile: { id: 'coord-1', role: 'coordinador' as string } },
  solicitudesDePersona: vi.fn(),
  createDeal: vi.fn(async () => 'deal-nuevo'),
  insertados: 0,
}))
vi.mock('@/lib/auth/require-role', () => ({ requireAuth: vi.fn(), requirePermission: vi.fn(async () => m.usuario) }))
vi.mock('@/lib/supabase/deals', () => ({ getDeals: vi.fn(), createDeal: m.createDeal, solicitudesDePersona: m.solicitudesDePersona }))
vi.mock('@/lib/supabase/tasks', () => ({ createTask: vi.fn() }))
vi.mock('@/lib/email/notifications/deal-created', () => ({ notifyDealCreated: vi.fn() }))
vi.mock('@/lib/deals/asesor-asignable', () => ({ esAsesorAsignable: vi.fn(async () => true) }))
vi.mock('@/lib/email/notify-with-escalation', () => ({ notifyWithEscalation: vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => {
      const q: Record<string, unknown> = {}
      for (const k of ['select', 'eq', 'in', 'order', 'limit']) q[k] = () => q
      q.maybeSingle = async () => ({ data: null, error: null })
      q.insert = () => { m.insertados++; return { select: () => ({ single: async () => ({ data: { id: 'c-nuevo' }, error: null }) }) } }
      return q
    },
  }),
}))

import { POST } from './route'
import { NextRequest } from 'next/server'

const cuerpo = {
  contact_name: 'Marta Gómez', contact_phone: '11 5555-4444', contact_email: 'Marta@Example.com',
  property_address: 'Av. Belgrano 1500', scheduled_date: '2026-12-10', origin: 'embudo',
  assigned_to: 'asesor-9', property_type: 'departamento', neighborhood: 'Monserrat', rooms: 2,
}
const post = (extra: object = {}) =>
  POST(new NextRequest('http://local/api/deals', { method: 'POST', body: JSON.stringify({ ...cuerpo, ...extra }) }))
const sol = (extra: object = {}) => ({
  id: 's-1', stage: 'request', scheduled_date: null, origin: 'embudo', assigned_to: null,
  property_address: 'Yatay 540', created_at: '2026-11-29T15:00:00Z', nombre: 'Marta', ...extra,
})

beforeEach(() => {
  m.usuario = { id: 'coord-1', profile: { id: 'coord-1', role: 'coordinador' } }
  m.solicitudesDePersona.mockReset().mockResolvedValue([sol()])
  m.createDeal.mockClear()
  m.insertados = 0
})

describe('coordinar a alguien con una solicitud abierta', () => {
  it('409 con la solicitud y sin escribir nada', async () => {
    const r = await post()
    expect(r.status).toBe(409)
    expect(await r.json()).toMatchObject({
      code: 'SOLICITUD_ABIERTA',
      solicitudes: [{ id: 's-1', nombre: 'Marta', direccion: 'Yatay 540', creada: '2026-11-29T15:00:00Z' }],
    })
    expect(m.createDeal).not.toHaveBeenCalled()
    expect(m.insertados).toBe(0)
    expect(m.solicitudesDePersona).toHaveBeenCalledWith({ emails: ['Marta@Example.com', 'marta@example.com'], telefono: expect.any(String) })
  })
  it('con nuevo_proceso: true crea sin preguntar; con otro valor pregunta', async () => {
    expect((await post({ nuevo_proceso: true })).status).toBe(200)
    expect(m.createDeal).toHaveBeenCalledTimes(1)
    expect((await post({ nuevo_proceso: 'true' })).status).toBe(409)
  })
  it('la clase gratuita y una coordinada con día no frenan', async () => {
    m.solicitudesDePersona.mockResolvedValue([sol({ origin: 'clase_gratuita' }), sol({ stage: 'scheduled', scheduled_date: '2026-12-09' })])
    expect((await post()).status).toBe(200)
  })
  it('coordinada sin día cuenta como solicitud', async () => {
    m.solicitudesDePersona.mockResolvedValue([sol({ stage: 'scheduled' })])
    expect((await post()).status).toBe(409)
  })
  it('a un asesor no se le revela una solicitud ajena o sin asesor; la suya sí', async () => {
    m.usuario = { id: 'as-1', profile: { id: 'as-1', role: 'asesor' } }
    m.solicitudesDePersona.mockResolvedValue([sol(), sol({ assigned_to: 'otro' })])
    expect((await post()).status).toBe(200)
    m.solicitudesDePersona.mockResolvedValue([sol({ assigned_to: 'as-1' })])
    expect((await post()).status).toBe(409)
  })
  it('si la consulta falla, no crea nada', async () => {
    m.solicitudesDePersona.mockRejectedValue(new Error('base'))
    expect((await post()).status).toBe(500)
    expect(m.createDeal).not.toHaveBeenCalled()
  })
})
