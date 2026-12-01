import { beforeEach, describe, expect, it, vi } from 'vitest'

const { estado, enviar } = vi.hoisted(() => ({
  estado: { role: 'dueno' as string, logueado: true, activo: true },
  enviar: vi.fn(),
}))
vi.mock('@/lib/auth/get-user', () => ({
  getUser: vi.fn(async () => (estado.logueado ? { id: 'u1', email: 'a@b.c', profile: { id: 'u1', role: estado.role, is_active: estado.activo } } : null)),
}))
vi.mock('@/lib/marketing/funnel-report', () => ({ sendFunnelReport: enviar }))

import { POST } from './route'

const pedir = (body: unknown) => POST(new Request('http://local/api/marketing/reports', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
  estado.role = 'dueno'; estado.logueado = true; estado.activo = true
  enviar.mockReset().mockResolvedValue({ success: true, from: '2026-11-30', to: '2026-11-30', recipients: ['x@y.z'], subject: 'S' })
})

describe('POST /api/marketing/reports (reportes-envio-permiso)', () => {
  it('coordinación, asesor y abogado: 403 en JSON y no sale nada', async () => {
    for (const rol of ['coordinador', 'asesor', 'abogado']) {
      estado.role = rol
      const r = await pedir({ type: 'daily' })
      expect(r.status).toBe(403)
      expect((await r.json()).error).toBe('No tenés permiso para ver las métricas del negocio.')
    }
    expect(enviar).not.toHaveBeenCalled()
  })
  it('sin sesión o usuario inactivo: 401 y no sale nada', async () => {
    estado.logueado = false
    expect((await pedir({ type: 'daily' })).status).toBe(401)
    estado.logueado = true; estado.activo = false
    expect((await pedir({ type: 'daily' })).status).toBe(401)
    expect(enviar).not.toHaveBeenCalled()
  })
  it('tipo o fechas inválidas: 400 y no sale nada', async () => {
    for (const b of [{ type: 'anual' }, { type: 'daily', dateFrom: 'ayer' }, { type: 'weekly', dateFrom: '2026-11-30', dateTo: '2026-11-01' }, { type: 'daily', dateFrom: 20261130 }]) {
      expect((await pedir(b)).status).toBe(400)
    }
    expect(enviar).not.toHaveBeenCalled()
  })
  it('admin y dueño lo envían como hoy (con un solo día, día único)', async () => {
    for (const rol of ['admin', 'dueno']) {
      estado.role = rol
      const r = await pedir({ type: 'daily', dateFrom: '2026-11-30' })
      expect(r.status).toBe(200)
      expect((await r.json()).success).toBe(true)
    }
    expect(enviar).toHaveBeenLastCalledWith('daily', { from: '2026-11-30', to: '2026-11-30' })
    await pedir({ type: 'monthly' })
    expect(enviar).toHaveBeenLastCalledWith('monthly', {})
  })
})
