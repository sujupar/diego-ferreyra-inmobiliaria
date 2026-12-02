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
import { fechasDelPedido } from '@/lib/marketing/fechas-reporte'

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
      expect((await r.json()).error).toBe('No tenés permiso para enviar el reporte.')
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
    for (const b of [
      { type: 'anual' }, { type: 'daily', dateFrom: 'ayer' }, { type: 'weekly', dateFrom: '2026-11-30', dateTo: '2026-11-01' },
      { type: 'daily', dateFrom: 20261130 }, { type: 'daily', dateFrom: '2026-02-31' }, { type: 'daily', dateTo: '2026-11-30' },
      { type: 'monthly', dateFrom: '2016-01-01', dateTo: '2026-11-30' }, null, [], { type: '' }, { type: null },
    ]) {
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
    await pedir({})
    expect(enviar).toHaveBeenLastCalledWith('daily', {})
  })
  it('cuerpo ilegible: 400, no el diario por defecto', async () => {
    const r = await POST(new Request('http://local/api/marketing/reports', { method: 'POST', body: '{no es json' }))
    expect(r.status).toBe(400)
    expect(enviar).not.toHaveBeenCalled()
  })
})

describe('fechasDelPedido', () => {
  it('ninguna, un día, un rango; el tope es 400 días', () => {
    expect(fechasDelPedido(undefined, undefined)).toEqual({})
    expect(fechasDelPedido('2026-11-30', undefined)).toEqual({ from: '2026-11-30', to: '2026-11-30' })
    expect(fechasDelPedido('2026-11-01', '2026-11-30')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(fechasDelPedido('2025-11-01', '2026-12-05')).toEqual({ from: '2025-11-01', to: '2026-12-05' })
    expect(fechasDelPedido('2025-10-01', '2026-11-30')).toBeNull()
    // Borde: 400 días de diferencia pasa, 401 no.
    expect(fechasDelPedido('2025-01-01', '2026-02-05')).not.toBeNull()
    expect(fechasDelPedido('2025-01-01', '2026-02-06')).toBeNull()
    expect(fechasDelPedido(undefined, '2026-11-30')).toBeNull()
  })
})

describe('rangoDelBoton (huecos-accesos-y-reporte)', () => {
  it('de noche en Argentina (ya es otro día en UTC) sigue siendo ayer', async () => {
    const { rangoDelBoton } = await import('@/lib/marketing/fechas-reporte')
    const nocheAR = new Date('2026-12-02T01:30:00Z') // martes 1/12, 22:30 en Argentina
    expect(rangoDelBoton('daily', nocheAR)).toEqual({ dateFrom: '2026-11-30', dateTo: '2026-11-30' })
    expect(rangoDelBoton('weekly', nocheAR)).toEqual({ dateFrom: '2026-11-24', dateTo: '2026-11-30' })
    expect(rangoDelBoton('monthly', nocheAR)).toEqual({ dateFrom: '2026-11-01', dateTo: '2026-11-30' })
    const mananaAR = new Date('2026-12-01T12:00:00Z') // martes 1/12, 9:00
    expect(rangoDelBoton('daily', mananaAR)).toEqual({ dateFrom: '2026-11-30', dateTo: '2026-11-30' })
  })
})
