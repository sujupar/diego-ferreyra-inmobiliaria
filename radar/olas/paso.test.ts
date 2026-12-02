import { describe, expect, it, vi } from 'vitest'
import { BloqueoInstagram } from '../instagram/bloqueo'
import type { ConfigRadar } from '../tipos'
import { pasoOlas, type DbOlas, type ArgsPasoOlas } from './paso'
import type { GrupoIA, OlaGuardada, ReelVentana } from './tipos'

const AHORA = new Date('2026-12-01T12:00:00Z')
const haceDias = (d: number) => new Date(AHORA.getTime() - d * 86_400_000).toISOString()
const CFG = { olasDias: 7, olasMinCuentas: 3 } as ConfigRadar

const reel = (o: Partial<ReelVentana> = {}): ReelVentana => ({
  shortcode: 'a', cuenta: 'inmo_ar', categoria: 'inmobiliario_ar', temaCategoria: 'impuestos',
  temaDetalle: 'suba de sellos', multiplicador: 3, vistas: 1000,
  publicadoAt: haceDias(1), comentarios: [], formato: null, ...o,
})
/** n reels argentinos de cuentas distintas: c1..cn, shortcodes s1..sn, multiplicador decreciente. */
const argentinos = (n: number, desde = 1) =>
  Array.from({ length: n }, (_, i) => reel({ shortcode: `s${desde + i}`, cuenta: `c${desde + i}`, multiplicador: 10 - i }))
const ola = (o: Partial<OlaGuardada> = {}): OlaGuardada => ({
  id: 'ola-1', tipo: 'tema', titulo: 'Sellos', resumen: 'Sube sellos', estado: 'activa',
  shortcodes: [], ejemplos: [], cuentas: 3, ultimaVez: haceDias(1), ...o,
})
const grupo = (o: Partial<GrupoIA> = {}): GrupoIA => ({
  olaId: null, tipo: 'tema', titulo: 'Sellos', resumen: 'r', preguntasGente: 'p',
  adaptacionDiego: 'a', reels: [], ...o,
})

function armar(o: {
  ventana?: ReelVentana[]
  activas?: OlaGuardada[]
  ocultas?: OlaGuardada[]
  viejos?: ReelVentana[]
  grupos?: GrupoIA[]
  refs?: string[]
  seco?: boolean
} = {}) {
  const db = {
    leerVentana: vi.fn<DbOlas['leerVentana']>(async () => o.ventana ?? argentinos(3)),
    leerClasificados: vi.fn<DbOlas['leerClasificados']>(async () => o.viejos ?? []),
    leerOlas: vi.fn<DbOlas['leerOlas']>(async (estados) => (estados.includes('activa') ? o.activas ?? [] : o.ocultas ?? [])),
    guardarOla: vi.fn<DbOlas['guardarOla']>(async (x) => x.id ?? 'nueva-1'),
    terminarOlas: vi.fn<DbOlas['terminarOlas']>(async () => undefined),
    refsConVideo: vi.fn<DbOlas['refsConVideo']>(async () => new Set(o.refs ?? [])),
  }
  const logs: string[] = []
  const a = {
    db,
    agrupar: vi.fn<ArgsPasoOlas['agrupar']>(async () => o.grupos ?? [grupo({ reels: [1, 2, 3] })]),
    bajarYSubir: vi.fn<ArgsPasoOlas['bajarYSubir']>(async (sc) => ({
      videoPath: `radar/${sc}.mp4`, portadaPath: null, mp4Local: `/tmp-radar/medios-${sc}/video.mp4`,
    })),
    borrar: vi.fn<ArgsPasoOlas['borrar']>(),
    obtenerCookies: vi.fn(async () => '/tmp-radar/cookies.txt'),
    cfg: CFG,
    runId: 'run-1',
    seco: o.seco ?? false,
    ahora: AHORA,
    log: vi.fn((m: string) => void logs.push(m)),
  }
  return { a, db, logs }
}

describe('pasoOlas', () => {
  it('con menos de olasMinCuentas cuentas distintas no llama a la IA', async () => {
    // "@C1" y "c1" son la misma cuenta: hay 2 distintas.
    const { a, db } = armar({ ventana: [reel({ shortcode: 'x', cuenta: '@C1' }), reel({ shortcode: 'y', cuenta: 'c1' }), reel({ shortcode: 'z', cuenta: 'c2' })] })
    const r = await pasoOlas(a)
    expect(a.agrupar).not.toHaveBeenCalled()
    expect(db.guardarOla).not.toHaveBeenCalled()
    expect(r.guardadas).toBe(0)
  })

  it('sin IA igual termina las activas que se apagaron', async () => {
    const vieja = ola({ id: 'ola-vieja', ultimaVez: haceDias(10) })
    const { a, db } = armar({ ventana: [], activas: [vieja] })
    const r = await pasoOlas(a)
    expect(a.agrupar).not.toHaveBeenCalled()
    expect(db.terminarOlas).toHaveBeenCalledWith(['ola-vieja'])
    expect(r.terminadas).toBe(1)
  })

  it('lee la ventana de los últimos olasDias días', async () => {
    const { a, db } = armar()
    await pasoOlas(a)
    expect(db.leerVentana).toHaveBeenCalledWith(new Date(AHORA.getTime() - 7 * 86_400_000))
  })

  it('avisa en el log si la ventana llegó al tope de 200 reels', async () => {
    const lleno = armar({ ventana: argentinos(200) })
    await pasoOlas(lleno.a)
    expect(lleno.logs).toContain('olas: la ventana llegó al tope de 200 reels; los más viejos quedan afuera')
    const corto = armar({ ventana: argentinos(199) })
    await pasoOlas(corto.a)
    expect(corto.logs.some((l) => l.includes('tope de 200'))).toBe(false)
  })

  it('porCodigo suma los reels de las activas que no están en la ventana', async () => {
    const ventana = argentinos(3)
    const activa = ola({ id: 'ola-1', shortcodes: ['s1', 'viejo1', 'viejo2'], ejemplos: ['s1'], ultimaVez: haceDias(2) })
    const viejos = [reel({ shortcode: 'viejo1', cuenta: 'v1', publicadoAt: haceDias(20) }), reel({ shortcode: 'viejo2', cuenta: 'v2', publicadoAt: haceDias(15) })]
    const { a, db } = armar({ ventana, activas: [activa], viejos, grupos: [grupo({ olaId: 'ola-1', reels: [2, 3] })] })
    await pasoOlas(a)
    expect(db.leerClasificados).toHaveBeenCalledWith(['viejo1', 'viejo2'])
    const guardada = db.guardarOla.mock.calls[0][0]
    // primera_vez sale del reel viejo: solo se sabe si porCodigo lo incluye.
    expect(guardada.primeraVez).toBe(haceDias(20))
    expect(guardada.cuentas).toBe(5)
  })

  it('guarda cada ola decidida y termina las que devuelve olasATerminar', async () => {
    const vieja = ola({ id: 'ola-vieja', ultimaVez: haceDias(10), shortcodes: ['q'] })
    const { a, db } = armar({ ventana: argentinos(6), activas: [vieja], grupos: [grupo({ reels: [1, 2, 3] }), grupo({ titulo: 'Otra', reels: [4, 5, 6] })] })
    const r = await pasoOlas(a)
    expect(db.guardarOla).toHaveBeenCalledTimes(2)
    expect(db.guardarOla.mock.calls.every((c) => c[1] === 'run-1')).toBe(true)
    expect(db.terminarOlas).toHaveBeenCalledWith(['ola-vieja'])
    expect(r).toEqual({ guardadas: 2, terminadas: 1 })
  })

  it('loguea los descartes de la verificación', async () => {
    const { a, logs } = armar({ grupos: [grupo({ reels: [1, 2] })] })
    await pasoOlas(a)
    expect(logs.some((l) => l.includes('descartado'))).toBe(true)
  })

  it('baja los ejemplos que no están en video_refs, una sola vez, y borra la carpeta local', async () => {
    const { a, db } = armar({ refs: ['s2'] })
    await pasoOlas(a)
    expect(db.refsConVideo).toHaveBeenCalledWith(['s1', 's2', 's3'])
    expect(a.bajarYSubir.mock.calls.map((c) => c[0])).toEqual(['s1', 's3'])
    expect(a.bajarYSubir).toHaveBeenCalledWith('s1', '/tmp-radar/cookies.txt')
    expect(a.borrar).toHaveBeenCalledWith('/tmp-radar/medios-s1')
    expect(a.borrar).toHaveBeenCalledWith('/tmp-radar/medios-s3')
    expect(a.obtenerCookies).toHaveBeenCalledTimes(1)
    expect(db.guardarOla.mock.calls[0][0].ejemplos).toEqual(['s1', 's2', 's3'])
  })

  it('un ejemplo que ya estaba en la ola guardada no se vuelve a bajar', async () => {
    const activa = ola({ id: 'ola-1', shortcodes: ['s1'], ejemplos: ['s1'] })
    const { a } = armar({ ventana: argentinos(3), activas: [activa], grupos: [grupo({ olaId: 'ola-1', reels: [1, 2, 3] })] })
    await pasoOlas(a)
    expect(a.bajarYSubir.mock.calls.map((c) => c[0])).toEqual(['s2', 's3'])
  })

  it('si no hay nada para bajar no pide las cookies', async () => {
    const { a } = armar({ refs: ['s1', 's2', 's3'] })
    await pasoOlas(a)
    expect(a.bajarYSubir).not.toHaveBeenCalled()
    expect(a.obtenerCookies).not.toHaveBeenCalled()
  })

  it('un ejemplo que falla al bajar se saca de los ejemplos, se loguea y el resto sigue', async () => {
    const { a, db, logs } = armar()
    a.bajarYSubir.mockImplementation(async (sc) => {
      if (sc === 's2') throw new Error('yt-dlp: 404')
      return { videoPath: `radar/${sc}.mp4`, portadaPath: null, mp4Local: `/tmp-radar/medios-${sc}/video.mp4` }
    })
    const r = await pasoOlas(a)
    expect(a.bajarYSubir).toHaveBeenCalledTimes(3)
    expect(db.guardarOla.mock.calls[0][0].ejemplos).toEqual(['s1', 's3'])
    expect(logs.some((l) => l.includes('s2') && l.includes('404'))).toBe(true)
    expect(r.guardadas).toBe(1)
  })

  it('las descargas van antes de escribir', async () => {
    const orden: string[] = []
    const { a, db } = armar()
    a.bajarYSubir.mockImplementation(async (sc) => {
      orden.push(`bajar ${sc}`)
      return { videoPath: '', portadaPath: null, mp4Local: `/t/${sc}/v.mp4` }
    })
    db.guardarOla.mockImplementation(async () => {
      orden.push('guardar')
      return 'x'
    })
    await pasoOlas(a)
    expect(orden).toEqual(['bajar s1', 'bajar s2', 'bajar s3', 'guardar'])
  })

  it.each([
    ['agrupar', (x: ReturnType<typeof armar>) => x.a.agrupar.mockRejectedValue(new Error('claude: exit 1'))],
    ['leerOlas', (x: ReturnType<typeof armar>) => x.db.leerOlas.mockRejectedValue(new Error('supabase'))],
    ['leerClasificados', (x: ReturnType<typeof armar>) => {
      x.db.leerOlas.mockImplementation(async (e) => (e.includes('activa') ? [ola({ shortcodes: ['otro'] })] : []))
      x.db.leerClasificados.mockRejectedValue(new Error('supabase'))
    }],
    ['refsConVideo', (x: ReturnType<typeof armar>) => x.db.refsConVideo.mockRejectedValue(new Error('supabase'))],
    ['obtenerCookies', (x: ReturnType<typeof armar>) => x.a.obtenerCookies.mockRejectedValue(new Error('sin sesión'))],
    ['bajarYSubir con freno de Instagram', (x: ReturnType<typeof armar>) => x.a.bajarYSubir.mockRejectedValue(new BloqueoInstagram('desafio', 'challenge'))],
  ])('si %s tira, no se escribe ninguna ola', async (_n, romper) => {
    const x = armar({ activas: [ola({ id: 'ola-vieja', ultimaVez: haceDias(10) })] })
    romper(x)
    await expect(pasoOlas(x.a)).rejects.toThrow()
    expect(x.db.guardarOla).not.toHaveBeenCalled()
    expect(x.db.terminarOlas).not.toHaveBeenCalled()
  })

  it('en seco agrupa y loguea, pero no baja ni escribe nada', async () => {
    const activa = ola({ id: 'ola-1', shortcodes: ['s9'], titulo: 'Vieja' })
    const vieja = ola({ id: 'ola-vieja', ultimaVez: haceDias(10) })
    const { a, db, logs } = armar({
      seco: true,
      ventana: argentinos(6),
      activas: [activa, vieja],
      grupos: [grupo({ titulo: 'Sellos', reels: [1, 2, 3] }), grupo({ olaId: 'ola-1', titulo: 'Vieja', reels: [4, 5, 6] })],
    })
    const r = await pasoOlas(a)
    expect(a.agrupar).toHaveBeenCalled()
    expect(logs).toContain('OLA nueva "Sellos" — 3 cuentas')
    expect(logs).toContain('OLA existente "Vieja" — 3 cuentas')
    expect(a.bajarYSubir).not.toHaveBeenCalled()
    expect(a.obtenerCookies).not.toHaveBeenCalled()
    expect(db.refsConVideo).not.toHaveBeenCalled()
    expect(db.guardarOla).not.toHaveBeenCalled()
    expect(db.terminarOlas).not.toHaveBeenCalled()
    expect(r).toEqual({ guardadas: 0, terminadas: 0 })
  })
})
