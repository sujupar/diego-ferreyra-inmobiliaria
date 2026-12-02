import { describe, it, expect, vi, beforeEach } from 'vitest'

const getUser = vi.fn()
vi.mock('@/lib/auth/get-user', () => ({ getUser: () => getUser() }))

type Rec = { table: string; eq: [string, unknown][]; order: unknown[]; in: unknown[] }
const calls: Rec[] = []
const signed = vi.fn()
let olas: unknown[] = []
let clasificados: unknown[] = []
let errorOlas: { message: string } | null = null

function builder(table: string) {
  const rec: Rec = { table, eq: [], order: [], in: [] }
  calls.push(rec)
  const b: Record<string, unknown> = {}
  b.select = () => b
  b.eq = (c: string, v: unknown) => { rec.eq.push([c, v]); return b }
  b.in = (c: string, v: unknown) => { rec.in.push([c, v]); return b }
  b.order = (c: string, o: unknown) => { rec.order.push([c, o]); return b }
  b.then = (res: (v: unknown) => unknown) => {
    if (table === 'radar_olas') {
      return Promise.resolve(errorOlas ? { data: null, error: errorOlas } : { data: olas, error: null }).then(res)
    }
    return Promise.resolve({ data: clasificados, error: null }).then(res)
  }
  return b
}
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (t: string) => builder(t),
    storage: { from: () => ({ createSignedUrls: (...a: unknown[]) => signed(...a) }) },
  }),
}))

import { GET } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  calls.length = 0
  errorOlas = null
  getUser.mockResolvedValue({ id: 'u1' })
  olas = [{
    id: 'o1', tipo: 'tema', titulo: 'T', resumen: 'R', preguntas_gente: 'P', adaptacion_diego: 'A',
    shortcodes: ['AAAAA1', 'BBBBB2', 'CCCCC3'], ejemplos: ['AAAAA1', 'CCCCC3'],
    cuentas: 3, primera_vez: '2026-11-25T00:00:00Z', ultima_vez: '2026-11-30T00:00:00Z', cuentas_ultimos_3_dias: 2,
  }]
  clasificados = [
    { ig_shortcode: 'AAAAA1', cuenta: 'uno', multiplicador: 2, vistas: 100, publicado_at: '2026-11-26T00:00:00Z' },
    { ig_shortcode: 'BBBBB2', cuenta: 'dos', multiplicador: 9, vistas: null, publicado_at: '2026-11-27T00:00:00Z' },
    { ig_shortcode: 'DDDDD4', cuenta: 'cuatro', multiplicador: 1, vistas: 5, publicado_at: '2026-11-28T00:00:00Z' },
  ]
  signed.mockResolvedValue({
    data: [
      { path: 'radar/AAAAA1.mp4', signedUrl: 'https://s/a.mp4', error: null },
      { path: 'radar/AAAAA1.jpg', signedUrl: 'https://s/a.jpg', error: null },
      { path: 'radar/CCCCC3.mp4', signedUrl: null, error: 'not found' },
    ],
    error: null,
  })
})

describe('GET /api/radar-olas', () => {
  it('401 sin sesión', async () => {
    getUser.mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
  })
  it('filtra estado=activa y ordena por ultima_vez desc', async () => {
    await GET()
    const c = calls.find((x) => x.table === 'radar_olas')!
    expect(c.eq).toContainEqual(['estado', 'activa'])
    expect(c.order).toContainEqual(['ultima_vez', { ascending: false }])
  })
  it('lee los reels con .in sobre todos los shortcodes y los ordena por multiplicador desc', async () => {
    const d = await (await GET()).json()
    const c = calls.find((x) => x.table === 'radar_clasificados')!
    expect(c.in[0]).toEqual(['ig_shortcode', ['AAAAA1', 'BBBBB2', 'CCCCC3']])
    expect(d.olas[0].reels.map((r: { shortcode: string }) => r.shortcode)).toEqual(['BBBBB2', 'AAAAA1'])
    expect(d.olas[0].reels[0]).toMatchObject({ cuenta: '@dos', url: 'https://www.instagram.com/reel/BBBBB2/', vistas: null })
  })
  it('firma mp4 y jpg de los ejemplos en una sola llamada; sin firma da null', async () => {
    const d = await (await GET()).json()
    expect(signed).toHaveBeenCalledTimes(1)
    expect(signed.mock.calls[0][0].sort()).toEqual(
      ['radar/AAAAA1.jpg', 'radar/AAAAA1.mp4', 'radar/CCCCC3.jpg', 'radar/CCCCC3.mp4'])
    expect(signed.mock.calls[0][1]).toBe(3600)
    const [e1, e2] = d.olas[0].ejemplos
    expect(e1).toMatchObject({ shortcode: 'AAAAA1', cuenta: '@uno', video_url: 'https://s/a.mp4', portada_url: 'https://s/a.jpg' })
    expect(e2).toMatchObject({ shortcode: 'CCCCC3', cuenta: '', multiplicador: null, video_url: null, portada_url: null })
  })
  it('no firma shortcodes con forma inválida', async () => {
    olas = [{ ...(olas[0] as object), shortcodes: ['../x'], ejemplos: ['../x'] }]
    await GET()
    expect(signed).not.toHaveBeenCalled()
  })
  it('cuentas_ultimos_3_dias se calcula al pedir, con los reels de la ola (no la columna guardada)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-30T12:00:00Z'))
    try {
      olas = [{ ...(olas[0] as object), shortcodes: ['AAAAA1', 'BBBBB2', 'CCCCC3', 'EEEEE5'], cuentas_ultimos_3_dias: 0 }]
      clasificados = [
        { ig_shortcode: 'AAAAA1', cuenta: '@Uno', multiplicador: 2, vistas: 1, publicado_at: '2026-11-29T00:00:00Z' },
        { ig_shortcode: 'BBBBB2', cuenta: 'uno', multiplicador: 3, vistas: 1, publicado_at: '2026-11-30T00:00:00Z' },
        { ig_shortcode: 'CCCCC3', cuenta: 'dos', multiplicador: 4, vistas: 1, publicado_at: '2026-11-27T12:00:00Z' },
        // Hace más de 3 días: no cuenta.
        { ig_shortcode: 'EEEEE5', cuenta: 'tres', multiplicador: 5, vistas: 1, publicado_at: '2026-11-27T11:59:59Z' },
        // No es de la ola: no cuenta aunque sea reciente.
        { ig_shortcode: 'DDDDD4', cuenta: 'cuatro', multiplicador: 1, vistas: 1, publicado_at: '2026-11-30T00:00:00Z' },
      ]
      const d = await (await GET()).json()
      expect(d.olas[0].cuentas_ultimos_3_dias).toBe(2)
    } finally {
      vi.useRealTimers()
    }
  })
  it('500 con {error} si falla la base', async () => {
    errorOlas = { message: 'boom' }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await GET()
    expect(res.status).toBe(500)
    expect(Object.keys(await res.json())).toEqual(['error'])
  })
})
