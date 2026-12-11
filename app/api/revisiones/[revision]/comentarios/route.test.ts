import { beforeEach, describe, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ user: null as unknown, listar: vi.fn(), guardar: vi.fn() }))
vi.mock('@/lib/auth/get-user', () => ({ getUser: async () => m.user }))
vi.mock('@/lib/supabase/revision-comentarios', () => ({ listarComentarios: m.listar, guardarComentario: m.guardar }))
import { NextRequest } from 'next/server'
import { GET, PUT } from './route'

const YO = '22222222-2222-4222-8222-222222222222'
const R = 'flujo-whatsapp-tasaciones'
const ctx = (revision = R) => ({ params: Promise.resolve({ revision }) })
const put = (b: unknown) => new NextRequest('http://l/x', { method: 'PUT', body: typeof b === 'string' ? b : JSON.stringify(b) })
const get = () => new NextRequest('http://l/x')
const como = (role: string, activo = true) => { m.user = { id: YO, profile: { role, is_active: activo } } }

beforeEach(() => {
  como('dueno')
  m.listar.mockReset().mockResolvedValue([])
  m.guardar.mockReset().mockResolvedValue({ actualizado_en: '2026-12-11T15:00:00Z' })
})

describe('comentarios de una revisión por la red', () => {
  it('sin sesión → 401 y no toca la base', async () => {
    m.user = null
    expect((await PUT(put({ item: 'general', texto: 'x' }), ctx())).status).toBe(401)
    expect((await GET(get(), ctx())).status).toBe(401)
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it.each(['asesor', 'coordinador', 'abogado'])('%s → 403', async (rol) => {
    como(rol)
    expect((await PUT(put({ item: 'general', texto: 'x' }), ctx())).status).toBe(403)
    expect((await GET(get(), ctx())).status).toBe(403)
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it('inactivo → 403', async () => {
    como('dueno', false)
    expect((await PUT(put({ item: 'general', texto: 'x' }), ctx())).status).toBe(403)
  })
  it('revisión desconocida → 404', async () => {
    expect((await PUT(put({ item: 'general', texto: 'x' }), ctx('otra'))).status).toBe(404)
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it('ítem inválido, texto inválido o JSON roto → 400 sin escribir', async () => {
    expect((await PUT(put({ item: 'nada', texto: 'x' }), ctx())).status).toBe(400)
    expect((await PUT(put({ item: 'general', texto: 3 }), ctx())).status).toBe(400)
    expect((await PUT(put('{no es json'), ctx())).status).toBe(400)
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it('dueño guarda su comentario con su id', async () => {
    const r = await PUT(put({ item: 'paso-1', texto: 'Mirá, esto cambialo' }), ctx())
    expect(r.status).toBe(200)
    expect(m.guardar).toHaveBeenCalledWith(R, 'paso-1', YO, 'Mirá, esto cambialo')
  })
  it('admin también puede', async () => {
    como('admin')
    expect((await PUT(put({ item: 'general', texto: '' }), ctx())).status).toBe(200)
  })
  it('si la base falla → 500 con mensaje amable', async () => {
    m.guardar.mockRejectedValue(new Error('caída'))
    const r = await PUT(put({ item: 'general', texto: 'x' }), ctx())
    expect(r.status).toBe(500)
    expect((await r.json()).error).toBe('No se pudo guardar el comentario.')
  })
  it('GET agrupa lo mío y lo de otros', async () => {
    m.listar.mockResolvedValue([
      { item: 'general', autor: YO, texto: 'mío', actualizado_en: 't', autor_nombre: 'Julian' },
      { item: 'general', autor: 'otro', texto: 'de Diego', actualizado_en: 't', autor_nombre: 'Diego Ferreyra' },
    ])
    const { data } = await (await GET(get(), ctx())).json()
    expect(data.mios).toEqual({ general: 'mío' })
    expect(data.otros.general[0].autor).toBe('Diego Ferreyra')
  })
})
