import { beforeEach, describe, expect, it, vi } from 'vitest'

const { estado, seccion } = vi.hoisted(() => ({
  estado: { role: 'coordinador', logueado: true, activo: true },
  seccion: vi.fn(),
}))
vi.mock('@/lib/auth/get-user', () => ({
  getUser: vi.fn(async () => (estado.logueado ? { id: 'u1', email: 'a@b.c', profile: { id: 'u1', role: estado.role, is_active: estado.activo } } : null)),
}))
vi.mock('@/lib/metrics/tablero/llamadas-servidor', () => ({ seccionLlamadasDelPeriodo: seccion }))

import { GET } from './route'

const SECCION = { ok: true, antesDeLaMedicion: false, medicionRecortada: false, datos: { solicitudes: 3 } }
const pedir = (q: string) => GET({ nextUrl: new URL(`http://local/api/metrics/llamadas?${q}`) } as never)

beforeEach(() => {
  estado.role = 'coordinador'; estado.logueado = true; estado.activo = true
  seccion.mockReset().mockResolvedValue(SECCION)
})

describe('GET /api/metrics/llamadas', () => {
  it('coordinación, admin y dueño: la sección sola, nada más en la respuesta', async () => {
    for (const rol of ['coordinador', 'admin', 'dueno']) {
      estado.role = rol
      const r = await pedir('desde=2026-12-01&hasta=2026-12-31')
      expect(r.status).toBe(200)
      const body = await r.json()
      expect(Object.keys(body)).toEqual(['llamadas'])
      expect(body.llamadas).toEqual(SECCION)
    }
    expect(seccion).toHaveBeenCalledWith({ desde: '2026-12-01', hasta: '2026-12-31' })
  })
  it('asesor y abogado: 403 sin leer nada', async () => {
    for (const rol of ['asesor', 'abogado']) {
      estado.role = rol
      expect((await pedir('desde=2026-12-01&hasta=2026-12-31')).status).toBe(403)
    }
    expect(seccion).not.toHaveBeenCalled()
  })
  it('sin sesión o inactivo: 401', async () => {
    estado.logueado = false
    expect((await pedir('desde=2026-12-01&hasta=2026-12-31')).status).toBe(401)
    estado.logueado = true; estado.activo = false
    expect((await pedir('desde=2026-12-01&hasta=2026-12-31')).status).toBe(401)
    expect(seccion).not.toHaveBeenCalled()
  })
  it('fechas inválidas: 400', async () => {
    for (const q of ['', 'desde=2026-12-31&hasta=2026-12-01', 'desde=ayer&hasta=2026-12-01']) {
      const r = await pedir(q)
      expect(r.status).toBe(400)
      expect((await r.json()).error).toBe('Fechas inválidas.')
    }
    expect(seccion).not.toHaveBeenCalled()
  })
})
