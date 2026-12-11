import { beforeEach, describe, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ guardar: vi.fn(), dueno: vi.fn() }))
vi.mock('@/lib/supabase/revision-comentarios', () => ({ guardarComentario: m.guardar, leerDueno: m.dueno }))
// El token real no está en el repo: en la prueba vale uno de mentira.
const BUENO = 'x'.repeat(43)
vi.mock('@/lib/revisiones/enlace-privado', () => ({ revisionDelEnlace: (t: unknown) => (t === BUENO ? 'flujo-whatsapp-tasaciones' : null) }))
import { NextRequest } from 'next/server'
import { PUT } from './route'

const DUENO = '33333333-3333-4333-8333-333333333333'
const R = 'flujo-whatsapp-tasaciones'
const ctx = (token = BUENO) => ({ params: Promise.resolve({ token }) })
const put = (b: unknown) => new NextRequest('http://l/x', { method: 'PUT', body: typeof b === 'string' ? b : JSON.stringify(b) })

beforeEach(() => {
  m.guardar.mockReset().mockResolvedValue({ actualizado_en: '2026-12-11T15:00:00Z', aplicado: true })
  m.dueno.mockReset().mockResolvedValue({ id: DUENO, nombre: 'Diego Ferreyra' })
})

describe('comentarios desde el enlace privado', () => {
  it('token que no es → 404 sin tocar la base', async () => {
    expect((await PUT(put({ item: 'general', texto: 'x', version: 1 }), ctx('y'.repeat(43)))).status).toBe(404)
    expect(m.dueno).not.toHaveBeenCalled()
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it('cuerpo inválido → 400 sin escribir', async () => {
    expect((await PUT(put({ item: 'nada', texto: 'x', version: 1 }), ctx())).status).toBe(400)
    expect((await PUT(put({ item: 'general', texto: 'x' }), ctx())).status).toBe(400)
    expect((await PUT(put('{roto'), ctx())).status).toBe(400)
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it('guarda a nombre del dueño', async () => {
    const r = await PUT(put({ item: 'paso-1', texto: 'Esto cambialo', version: 7 }), ctx())
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ ok: true, aplicado: true })
    expect(m.guardar).toHaveBeenCalledWith(R, 'paso-1', DUENO, 'Esto cambialo', 7)
  })
  it('devuelve aplicado false cuando la base tiene una versión más nueva', async () => {
    m.guardar.mockResolvedValue({ actualizado_en: 'x', aplicado: false })
    expect(await (await PUT(put({ item: 'general', texto: 'a', version: 2 }), ctx())).json()).toMatchObject({ aplicado: false })
  })
  it('sin dueño activo → 404', async () => {
    m.dueno.mockResolvedValue(null)
    expect((await PUT(put({ item: 'general', texto: 'x', version: 1 }), ctx())).status).toBe(404)
    expect(m.guardar).not.toHaveBeenCalled()
  })
  it('si la base falla → 500 con mensaje amable', async () => {
    m.guardar.mockRejectedValue(new Error('caída'))
    const r = await PUT(put({ item: 'general', texto: 'x', version: 1 }), ctx())
    expect(r.status).toBe(500)
    expect((await r.json()).error).toBe('No se pudo guardar el comentario.')
  })
})
