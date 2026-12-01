/**
 * crm-mover-tarjetas (D2): quién puede mover, "el proceso cambió" (desde) y la nota que se
 * agrega sin pisar las notas.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { estado } = vi.hoisted(() => ({
  estado: {
    usuario: { id: 'u-coord', profile: { role: 'coordinador' } },
    deal: { stage: 'scheduled', scheduled_date: '2026-12-03', assigned_to: 'u-asesor', notes: 'Mensaje del lead', appraisal_id: null, property_address: 'x', contact_id: 'c' } as Record<string, unknown>,
    llamadas: [] as { stage: string; notes: unknown }[],
  },
}))

vi.mock('@/lib/auth/require-role', () => ({ requirePermission: vi.fn(async () => estado.usuario) }))
vi.mock('@/lib/deals/datos-cliente', async () => {
  const real = await vi.importActual<typeof import('@/lib/deals/datos-cliente')>('@/lib/deals/datos-cliente')
  return { ...real, leerDatosDelProceso: vi.fn(async () => ({ stage: estado.deal.stage, faltan: [] })) }
})
vi.mock('@/lib/supabase/deals', () => ({
  updateDealStage: vi.fn(async (_id: string, stage: string, o: { notes?: unknown }) => { estado.llamadas.push({ stage, notes: o?.notes }) }),
  linkPropertyToDeal: vi.fn(),
  linkAppraisalToDeal: vi.fn(),
  getDeal: vi.fn(async () => estado.deal),
}))
vi.mock('@/lib/supabase/tasks', () => ({ createTaskForRole: vi.fn(async () => {}) }))
vi.mock('@/lib/email/notifications/appraisal-sent', () => ({ notifyAppraisalSent: vi.fn(async () => {}) }))
vi.mock('@/lib/email/notifications/visit-completed', () => ({ notifyVisitCompleted: vi.fn(async () => {}) }))
vi.mock('@/lib/email/notify-with-escalation', () => ({ notifyWithEscalation: vi.fn(async () => {}) }))

import { POST } from './route'
import { NextRequest } from 'next/server'

const params = Promise.resolve({ id: 'deal-1' })
const pedido = (body: unknown) => new NextRequest('http://local/api/deals/deal-1/advance', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})

beforeEach(() => {
  estado.usuario = { id: 'u-coord', profile: { role: 'coordinador' } }
  estado.deal = { stage: 'scheduled', scheduled_date: '2026-12-03', assigned_to: 'u-asesor', notes: 'Mensaje del lead', appraisal_id: null, property_address: 'x', contact_id: 'c' }
  estado.llamadas = []
})

describe('quién puede mover', () => {
  it('un asesor sobre un proceso ajeno → 403 y no se mueve', async () => {
    estado.usuario = { id: 'u-otro', profile: { role: 'asesor' } }
    const res = await POST(pedido({ stage: 'not_visited' }), { params })
    expect(res.status).toBe(403)
    expect(estado.llamadas).toEqual([])
  })
  it('el asesor sobre el suyo y la coordinación sobre cualquiera → avanzan', async () => {
    estado.usuario = { id: 'u-asesor', profile: { role: 'asesor' } }
    expect((await POST(pedido({ stage: 'not_visited' }), { params })).status).toBe(200)
    estado.usuario = { id: 'u-coord', profile: { role: 'coordinador' } }
    expect((await POST(pedido({ stage: 'not_visited' }), { params })).status).toBe(200)
  })
  it('el rol viejo agent no mueve procesos', async () => {
    estado.usuario = { id: 'u-asesor', profile: { role: 'agent' } }
    expect((await POST(pedido({ stage: 'not_visited' }), { params })).status).toBe(403)
  })
})

describe('desde: el proceso cambió', () => {
  it('si ya no está en esa etapa → 409 y no se mueve', async () => {
    estado.deal = { ...estado.deal, stage: 'visited' }
    const res = await POST(pedido({ stage: 'not_visited', desde: 'coordinada' }), { params })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ code: 'YA_CAMBIO_DE_ETAPA' })
    expect(estado.llamadas).toEqual([])
  })
  it('si sigue en esa etapa → avanza', async () => {
    expect((await POST(pedido({ stage: 'not_visited', desde: 'coordinada' }), { params })).status).toBe(200)
  })
  it('una etapa inventada → 400', async () => {
    expect((await POST(pedido({ stage: 'not_visited', desde: 'cualquiera' }), { params })).status).toBe(400)
  })
})

describe('nota que se agrega', () => {
  it('se pega debajo de las notas; sin nota ni notes, las notas no se tocan', async () => {
    await POST(pedido({ stage: 'lost', nota: 'Descartado desde el tablero: ya vendió' }), { params })
    expect(estado.llamadas[0]).toEqual({ stage: 'lost', notes: 'Mensaje del lead\n\nDescartado desde el tablero: ya vendió' })
    await POST(pedido({ stage: 'not_visited' }), { params })
    expect(estado.llamadas[1]).toEqual({ stage: 'not_visited', notes: undefined })
  })
  it('sin notas previas, la nota sola', async () => {
    estado.deal = { ...estado.deal, notes: null }
    await POST(pedido({ stage: 'lost', nota: 'Motivo' }), { params })
    expect(estado.llamadas[0].notes).toBe('Motivo')
  })
})
