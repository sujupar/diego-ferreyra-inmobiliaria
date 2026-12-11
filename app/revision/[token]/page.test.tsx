import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
const m = vi.hoisted(() => ({ dueno: vi.fn(), listar: vi.fn() }))
vi.mock('@/lib/supabase/revision-comentarios', () => ({ leerDueno: m.dueno, listarComentarios: m.listar }))
const BUENO = 'x'.repeat(43)
vi.mock('@/lib/revisiones/enlace-privado', () => ({ revisionDelEnlace: (t: unknown) => (t === BUENO ? 'flujo-whatsapp-tasaciones' : null) }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND') } }))
import Pagina from './page'

const DUENO = '33333333-3333-4333-8333-333333333333'
const abrir = (token: string) => Pagina({ params: Promise.resolve({ token }) })

beforeEach(() => {
  m.dueno.mockReset().mockResolvedValue({ id: DUENO, nombre: 'Diego Ferreyra' })
  m.listar.mockReset().mockResolvedValue([
    { item: 'general', autor: DUENO, texto: 'Lo mío', actualizado_en: '2026-12-11T15:00:00Z', autor_nombre: 'Diego Ferreyra', version: 3 },
    { item: 'general', autor: 'otro', texto: 'De Julian', actualizado_en: '2026-12-11T15:00:00Z', autor_nombre: 'Julian', version: 1 },
  ])
})

describe('página del enlace privado', () => {
  it('token que no es → 404 sin leer la base', async () => {
    await expect(abrir('y'.repeat(43))).rejects.toThrow('NOT_FOUND')
    expect(m.listar).not.toHaveBeenCalled()
  })
  it('sin dueño activo → 404', async () => {
    m.dueno.mockResolvedValue(null)
    await expect(abrir(BUENO)).rejects.toThrow('NOT_FOUND')
  })
  it('muestra a nombre de quién se guarda, lo del dueño editable y lo de otros debajo', async () => {
    const html = renderToStaticMarkup(await abrir(BUENO))
    expect(html).toContain('a nombre de <b>Diego Ferreyra</b>')
    expect(html).toContain('Lo mío')
    expect(html).toContain('De Julian')
    expect(html).not.toContain(DUENO)
  })
})
