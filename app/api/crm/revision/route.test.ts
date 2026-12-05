import { beforeEach, describe, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ user: null as unknown, decidir: vi.fn(), nota: vi.fn(), deshacer: vi.fn() }))
vi.mock('@/lib/auth/get-user', () => ({ getUser: async () => m.user }))
vi.mock('@/lib/supabase/revision', () => ({ decidir: m.decidir, guardarNota: m.nota, deshacer: m.deshacer }))
import { NextRequest } from 'next/server'
import { POST } from './[id]/route'
import { PUT } from './[id]/nota/route'
import { POST as DESHACER } from './[id]/deshacer/route'
const ID = '11111111-1111-4111-8111-111111111111'
const YO = '22222222-2222-4222-8222-222222222222'
const ctx = (id = ID) => ({ params: Promise.resolve({ id }) })
const req = (b: unknown) => new NextRequest('http://l/x', { method: 'POST', body: JSON.stringify(b) })
const como = (role: string, activo = true) => { m.user = { id: YO, profile: { role, is_active: activo } } }
beforeEach(() => {
  como('coordinador')
  for (const f of [m.decidir, m.nota, m.deshacer]) f.mockReset().mockResolvedValue({ ok: true, avisos: [] })
})

describe('revisión por la red', () => {
  it('sin sesión → 401', async () => {
    m.user = null
    expect((await POST(req({ tipo: 'solicitudes', accion: 'llamar' }), ctx())).status).toBe(401)
  })
  it('tipo desconocido → 400; id inválido → 404', async () => {
    expect((await POST(req({ tipo: 'otra', accion: 'llamar' }), ctx())).status).toBe(400)
    expect((await POST(req({ tipo: 'solicitudes', accion: 'llamar' }), ctx('x'))).status).toBe(404)
    expect(m.decidir).not.toHaveBeenCalled()
  })
  it.each([['asesor', 'solicitudes'], ['abogado', 'solicitudes'], ['coordinador', 'coordinadas'], ['abogado', 'coordinadas']])('%s en %s → 403', async (rol, tipo) => {
    como(rol)
    expect((await POST(req({ tipo, accion: 'descartar', motivo: 'x' }), ctx())).status).toBe(403)
    expect((await PUT(req({ tipo, nota: 'x' }), ctx())).status).toBe(403)
    expect((await DESHACER(req({ tipo }), ctx())).status).toBe(403)
    expect(m.decidir).not.toHaveBeenCalled()
    expect(m.nota).not.toHaveBeenCalled()
  })
  it('inactivo → 403', async () => {
    como('coordinador', false)
    expect((await PUT(req({ tipo: 'solicitudes', nota: 'x' }), ctx())).status).toBe(403)
  })
  it('el asesor solo toca lo suyo: la capa de datos recibe su id', async () => {
    como('asesor')
    expect((await POST(req({ tipo: 'coordinadas', accion: 'visita' }), ctx())).status).toBe(200)
    expect(m.decidir).toHaveBeenCalledWith('coordinadas', ID, { accion: 'visita' }, YO, YO, undefined)
  })
  it('la nota viaja con la decisión; una nota inválida corta antes de escribir', async () => {
    await POST(req({ tipo: 'solicitudes', accion: 'llamar', fecha: '2099-01-01', nota: 'hola' }), ctx())
    expect(m.decidir).not.toHaveBeenCalled() // fecha a más de 180 días
    await POST(req({ tipo: 'solicitudes', accion: 'descartar', motivo: 'x', nota: 'hola' }), ctx())
    expect(m.decidir).toHaveBeenCalledWith('solicitudes', ID, { accion: 'descartar', motivo: 'x' }, YO, null, 'hola')
    m.decidir.mockClear()
    expect((await POST(req({ tipo: 'solicitudes', accion: 'descartar', motivo: 'x', nota: 5 }), ctx())).status).toBe(400)
    expect(m.decidir).not.toHaveBeenCalled()
  })
  it('dueño: todas (asesor null)', async () => {
    como('dueno')
    await PUT(req({ tipo: 'coordinadas', nota: 'hola' }), ctx())
    expect(m.nota).toHaveBeenCalledWith('coordinadas', ID, 'hola', YO, null)
  })
  it('valida la decisión antes de escribir', async () => {
    expect((await POST(req({ tipo: 'solicitudes', accion: 'descartar' }), ctx())).status).toBe(400)
    expect((await PUT(req({ tipo: 'solicitudes' }), ctx())).status).toBe(400)
    expect(m.decidir).not.toHaveBeenCalled()
  })
  it('un 422 con faltan se pasa tal cual', async () => {
    como('asesor')
    m.decidir.mockResolvedValue({ ok: false, status: 422, error: 'Faltan datos', faltan: ['email'] })
    const r = await POST(req({ tipo: 'coordinadas', accion: 'visita' }), ctx())
    expect(r.status).toBe(422)
    expect(await r.json()).toMatchObject({ faltan: ['email'] })
  })
  it('un error de la base → 500 sin detalles', async () => {
    m.decidir.mockRejectedValue(new Error('secreto'))
    const r = await POST(req({ tipo: 'solicitudes', accion: 'llamar' }), ctx())
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('secreto')
  })
})
