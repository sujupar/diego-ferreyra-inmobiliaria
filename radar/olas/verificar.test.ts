import { describe, it, expect } from 'vitest'
import { verificarGrupos, elegirEjemplos, olasATerminar } from './verificar'
import type { GrupoIA, OlaGuardada, ReelVentana } from './tipos'

const AHORA = new Date('2026-12-01T12:00:00Z')
const haceDias = (d: number) => new Date(AHORA.getTime() - d * 86_400_000).toISOString()

const reel = (o: Partial<ReelVentana> = {}): ReelVentana => ({
  shortcode: 'a', cuenta: 'inmo_ar', categoria: 'inmobiliario_ar', temaCategoria: 'impuestos',
  temaDetalle: 'suba de sellos', multiplicador: 3, vistas: 1000,
  publicadoAt: haceDias(1), comentarios: [], formato: null, ...o,
})
const ola = (o: Partial<OlaGuardada> = {}): OlaGuardada => ({
  id: 'ola-1', tipo: 'tema', titulo: 'Sellos', resumen: 'Sube sellos', estado: 'activa',
  shortcodes: [], ejemplos: [], cuentas: 3, ultimaVez: haceDias(1), ...o,
})
const grupo = (o: Partial<GrupoIA> = {}): GrupoIA => ({
  olaId: null, tipo: 'tema', titulo: 'Sellos', resumen: 'r', preguntasGente: 'p',
  adaptacionDiego: 'a', reels: [], ...o,
})

/** n reels argentinos de cuentas distintas: c1..cn, shortcodes s1..sn. */
const argentinos = (n: number, desde = 1) =>
  Array.from({ length: n }, (_, i) => reel({ shortcode: `s${desde + i}`, cuenta: `c${desde + i}` }))

function correr(o: {
  grupos: GrupoIA[]; ventana: ReelVentana[]; activas?: OlaGuardada[]; ocultas?: OlaGuardada[]
  porCodigo?: Map<string, ReelVentana>; minCuentas?: number
}) {
  const porCodigo = o.porCodigo ?? new Map(o.ventana.map((r) => [r.shortcode, r]))
  return verificarGrupos({
    grupos: o.grupos, ventana: o.ventana, porCodigo,
    activas: o.activas ?? [], ocultas: o.ocultas ?? [],
    minCuentas: o.minCuentas ?? 3, dias: 7, ahora: AHORA,
  })
}

describe('verificarGrupos — números', () => {
  it('ignora los números fuera de 1..N', () => {
    const v = argentinos(3)
    const { olas } = correr({ grupos: [grupo({ reels: [0, 1, 2, 3, 4, 99, -1] })], ventana: v })
    expect(olas).toHaveLength(1)
    expect(olas[0].shortcodes).toEqual(['s1', 's2', 's3'])
  })
  it('un número repetido entre grupos se lo queda el primero', () => {
    const v = argentinos(6)
    const { olas, descartes } = correr({
      grupos: [grupo({ titulo: 'A', reels: [1, 2, 3] }), grupo({ titulo: 'B', reels: [3, 4, 5] })],
      ventana: v,
    })
    expect(olas.map((o) => o.titulo)).toEqual(['A'])
    expect(olas[0].shortcodes).toEqual(['s1', 's2', 's3'])
    expect(descartes).toEqual([
      'Grupo "B": 1 reels ya estaban en otro grupo (o repetidos) y se sacaron.',
      'Grupo "B" descartado: tiene 2 cuentas distintas en los últimos 7 días y hacen falta 3.',
    ])
  })
  it('dedupe dentro de un mismo grupo', () => {
    const v = argentinos(3)
    const { olas } = correr({ grupos: [grupo({ reels: [1, 1, 2, 3, 2] })], ventana: v })
    expect(olas[0].shortcodes).toEqual(['s1', 's2', 's3'])
  })
})

describe('verificarGrupos — olaId', () => {
  it('un olaId inventado se trata como nueva, con anotación', () => {
    const v = argentinos(3)
    const { olas, descartes } = correr({ grupos: [grupo({ olaId: 'inventado', reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(1)
    expect(olas[0].id).toBeNull()
    expect(descartes.some((d) => d.includes('inventado'))).toBe(true)
  })
  it('un olaId de una oculta también se trata como nueva (y aplica la regla de oculta)', () => {
    const v = argentinos(3)
    const oculta = ola({ id: 'OCU', estado: 'oculta', shortcodes: ['s1', 's2'] })
    const { olas, descartes } = correr({
      grupos: [grupo({ olaId: 'OCU', reels: [1, 2, 3] })], ventana: v, ocultas: [oculta],
    })
    expect(olas).toHaveLength(0)
    expect(descartes.some((d) => d.includes('OCU'))).toBe(true)
    expect(descartes.some((d) => /oculta/i.test(d))).toBe(true)
  })
  it('una nueva con olaId inventado igual tiene que cumplir el mínimo', () => {
    const v = argentinos(2)
    const { olas } = correr({ grupos: [grupo({ olaId: 'x', reels: [1, 2] })], ventana: v })
    expect(olas).toHaveLength(0)
  })
  it('dos grupos con el mismo olaId: el segundo se descarta', () => {
    const v = argentinos(4)
    const activa = ola({ id: 'ACT', shortcodes: ['viejo'], cuentas: 3 })
    const { olas, descartes } = correr({
      grupos: [grupo({ titulo: 'Primero', olaId: 'ACT', reels: [1] }), grupo({ titulo: 'Segundo', olaId: 'ACT', reels: [2] })],
      ventana: v, activas: [activa],
    })
    expect(olas).toHaveLength(1)
    expect(olas[0].titulo).toBe('Primero')
    expect(descartes.some((d) => d.includes('Segundo') && d.includes('ACT'))).toBe(true)
  })
})

describe('verificarGrupos — ola nueva de tema', () => {
  it('3 cuentas inmobiliario_ar → pasa', () => {
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3] })], ventana: argentinos(3) })
    expect(olas).toHaveLength(1)
    expect(olas[0]).toMatchObject({ id: null, tipo: 'tema', cuentas: 3 })
  })
  it('2 argentinas y 1 de otro país → se descarta', () => {
    const v = [...argentinos(2), reel({ shortcode: 'x1', cuenta: 'esp', categoria: 'inmobiliario_otro_pais' })]
    const { olas, descartes } = correr({ grupos: [grupo({ titulo: 'Flojo', reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(0)
    expect(descartes.some((d) => d.includes('Flojo'))).toBe(true)
  })
  it('3 argentinas y 2 de otro país → pasa con los 5 reels', () => {
    const v = [
      ...argentinos(3),
      reel({ shortcode: 'x1', cuenta: 'esp', categoria: 'inmobiliario_otro_pais' }),
      reel({ shortcode: 'x2', cuenta: 'mex', categoria: 'inmobiliario_otro_pais' }),
    ]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3, 4, 5] })], ventana: v })
    expect(olas).toHaveLength(1)
    expect(olas[0].shortcodes).toEqual(['s1', 's2', 's3', 'x1', 'x2'])
    expect(olas[0].cuentas).toBe(5)
  })
  it('tres reels de una sola cuenta no son una ola', () => {
    const v = [reel({ shortcode: 'a1' }), reel({ shortcode: 'a2' }), reel({ shortcode: 'a3' })]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(0)
  })
})

describe('verificarGrupos — ola nueva de formato', () => {
  it('solo cuentan los reels con formato; 3 cuentas de cualquier categoría → pasa', () => {
    const v = [
      reel({ shortcode: 'f1', cuenta: 'a', categoria: 'formato_otro_rubro', formato: 'pizarra' }),
      reel({ shortcode: 'f2', cuenta: 'b', categoria: 'inmobiliario_otro_pais', formato: 'pizarra' }),
      reel({ shortcode: 'f3', cuenta: 'c', categoria: 'inmobiliario_ar', formato: 'pizarra' }),
      reel({ shortcode: 'f4', cuenta: 'd', formato: null }),
    ]
    const { olas } = correr({ grupos: [grupo({ tipo: 'formato', reels: [1, 2, 3, 4] })], ventana: v })
    expect(olas).toHaveLength(1)
    expect(olas[0].tipo).toBe('formato')
    expect(olas[0].shortcodes).toEqual(['f1', 'f2', 'f3'])
  })
  it('si sin los reels sin formato quedan menos de minCuentas → se descarta', () => {
    const v = [
      reel({ shortcode: 'f1', cuenta: 'a', formato: 'pizarra' }),
      reel({ shortcode: 'f2', cuenta: 'b', formato: 'pizarra' }),
      reel({ shortcode: 'f3', cuenta: 'c', formato: null }),
    ]
    const { olas, descartes } = correr({ grupos: [grupo({ tipo: 'formato', titulo: 'Pizarra', reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(0)
    expect(descartes.some((d) => d.includes('Pizarra'))).toBe(true)
  })
})

describe('verificarGrupos — ola existente', () => {
  it('acumula shortcodes y cuentas; no exige minCuentas', () => {
    const viejos = [reel({ shortcode: 'v1', cuenta: 'c1', publicadoAt: haceDias(10) }), reel({ shortcode: 'v2', cuenta: 'c2', publicadoAt: haceDias(9) })]
    const v = [reel({ shortcode: 'n1', cuenta: 'c3' })]
    const porCodigo = new Map([...viejos, ...v].map((r) => [r.shortcode, r]))
    const activa = ola({ id: 'ACT', shortcodes: ['v1', 'v2'], cuentas: 2 })
    const { olas } = correr({ grupos: [grupo({ olaId: 'ACT', reels: [1] })], ventana: v, porCodigo, activas: [activa] })
    expect(olas).toHaveLength(1)
    expect(olas[0].id).toBe('ACT')
    expect(olas[0].shortcodes).toEqual(['v1', 'v2', 'n1'])
    expect(olas[0].cuentas).toBe(3)
  })
  it('cuentas nunca baja aunque falten reels viejos en porCodigo', () => {
    const v = [reel({ shortcode: 'n1', cuenta: 'c1' })]
    const activa = ola({ id: 'ACT', shortcodes: ['v1', 'v2', 'v3', 'v4'], cuentas: 4 })
    const { olas } = correr({ grupos: [grupo({ olaId: 'ACT', reels: [1] })], ventana: v, activas: [activa] })
    expect(olas[0].cuentas).toBe(4)
    expect(olas[0].shortcodes).toEqual(['v1', 'v2', 'v3', 'v4', 'n1'])
  })
  it('una existente sin reels nuevos válidos igual vuelve (refrescada)', () => {
    const viejo = reel({ shortcode: 'v1', cuenta: 'c1', publicadoAt: haceDias(2) })
    const activa = ola({ id: 'ACT', shortcodes: ['v1'], cuentas: 3 })
    const { olas } = correr({
      grupos: [grupo({ olaId: 'ACT', reels: [99] })], ventana: [reel({ shortcode: 'z' })],
      porCodigo: new Map([['v1', viejo]]), activas: [activa],
    })
    expect(olas).toHaveLength(1)
    expect(olas[0]).toMatchObject({ id: 'ACT', shortcodes: ['v1'], cuentas: 3 })
  })
  it('existente de formato: los reels nuevos sin formato no se suman', () => {
    const v = [reel({ shortcode: 'n1', cuenta: 'c9', formato: null }), reel({ shortcode: 'n2', cuenta: 'c8', formato: 'pizarra' })]
    const activa = ola({ id: 'ACT', tipo: 'formato', shortcodes: ['v1'], cuentas: 1 })
    const { olas } = correr({ grupos: [grupo({ tipo: 'formato', olaId: 'ACT', reels: [1, 2] })], ventana: v, activas: [activa] })
    expect(olas[0].shortcodes).toEqual(['v1', 'n2'])
  })
  it('a una existente no le aplica la regla de oculta', () => {
    const v = argentinos(2)
    const activa = ola({ id: 'ACT', shortcodes: [], cuentas: 2 })
    const oculta = ola({ id: 'OCU', estado: 'oculta', shortcodes: ['s1', 's2'] })
    const { olas } = correr({ grupos: [grupo({ olaId: 'ACT', reels: [1, 2] })], ventana: v, activas: [activa], ocultas: [oculta] })
    expect(olas).toHaveLength(1)
  })
})

describe('verificarGrupos — ajustes de la revisión', () => {
  it('a una existente no se le suman reels nuevos más viejos que `dias`', () => {
    const v = [reel({ shortcode: 'n1', cuenta: 'c1', publicadoAt: haceDias(8) }), reel({ shortcode: 'n2', cuenta: 'c2', publicadoAt: haceDias(2) })]
    const activa = ola({ id: 'ACT', shortcodes: ['v1'], cuentas: 1, ultimaVez: haceDias(9) })
    const { olas } = correr({ grupos: [grupo({ olaId: 'ACT', reels: [1, 2] })], ventana: v, activas: [activa] })
    expect(olas[0].shortcodes).toEqual(['v1', 'n2'])
  })
  it('la unión de una existente usa los reels del propio grupo aunque no estén en porCodigo', () => {
    const v = [reel({ shortcode: 'n1', cuenta: 'c1', publicadoAt: haceDias(1), multiplicador: 5 })]
    const activa = ola({ id: 'ACT', shortcodes: ['v1'], cuentas: 0, ultimaVez: haceDias(5), ejemplos: ['v1'] })
    const { olas } = correr({ grupos: [grupo({ olaId: 'ACT', reels: [1] })], ventana: v, activas: [activa], porCodigo: new Map() })
    expect(olas[0]).toMatchObject({ ultimaVez: haceDias(1), ejemplos: ['n1'], cuentas: 1, cuentasUltimos3Dias: 1 })
  })
  it('"Ana", "@ana" y "ana " son una sola cuenta → no llega al mínimo', () => {
    const v = [reel({ shortcode: 'a1', cuenta: 'Ana' }), reel({ shortcode: 'a2', cuenta: '@ana' }), reel({ shortcode: 'a3', cuenta: 'ana ' })]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(0)
  })
  it('un reel de exactamente `dias` cuenta para el mínimo', () => {
    const v = [...argentinos(2), reel({ shortcode: 'borde', cuenta: 'c9', publicadoAt: haceDias(7) })]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(1)
  })
  it('un reel de exactamente 3 días cuenta para cuentasUltimos3Dias', () => {
    const v = [
      reel({ shortcode: 's1', cuenta: 'c1', publicadoAt: haceDias(3) }),
      reel({ shortcode: 's2', cuenta: 'c2', publicadoAt: haceDias(5) }),
      reel({ shortcode: 's3', cuenta: 'c3', publicadoAt: haceDias(5) }),
    ]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3] })], ventana: v })
    expect(olas[0].cuentasUltimos3Dias).toBe(1)
  })
})

describe('verificarGrupos — ocultas', () => {
  it('una nueva que comparte más del 50 % con una oculta se descarta', () => {
    const v = argentinos(3)
    const oculta = ola({ id: 'OCU', titulo: 'Vieja', estado: 'oculta', shortcodes: ['s1', 's2'] })
    const { olas, descartes } = correr({ grupos: [grupo({ titulo: 'Repetida', reels: [1, 2, 3] })], ventana: v, ocultas: [oculta] })
    expect(olas).toHaveLength(0)
    expect(descartes.some((d) => d.includes('Repetida') && d.includes('Vieja'))).toBe(true)
  })
  it('con 50 % exacto pasa', () => {
    const v = argentinos(4)
    const oculta = ola({ id: 'OCU', estado: 'oculta', shortcodes: ['s1', 's2'] })
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3, 4] })], ventana: v, ocultas: [oculta] })
    expect(olas).toHaveLength(1)
  })
})

describe('verificarGrupos — ventana de días', () => {
  it('un reel más viejo que `dias` no cuenta para el mínimo de una nueva', () => {
    const v = [...argentinos(2), reel({ shortcode: 'viejo', cuenta: 'c9', publicadoAt: haceDias(8) })]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(0)
  })
  it('pero si el mínimo se cumple, el reel viejo queda como apoyo', () => {
    const v = [...argentinos(3), reel({ shortcode: 'viejo', cuenta: 'c9', publicadoAt: haceDias(8) })]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3, 4] })], ventana: v })
    expect(olas).toHaveLength(1)
    expect(olas[0].shortcodes).toContain('viejo')
  })
  it('también aplica a las de formato', () => {
    const v = [
      reel({ shortcode: 'f1', cuenta: 'a', formato: 'pizarra' }),
      reel({ shortcode: 'f2', cuenta: 'b', formato: 'pizarra' }),
      reel({ shortcode: 'f3', cuenta: 'c', formato: 'pizarra', publicadoAt: haceDias(8) }),
    ]
    const { olas } = correr({ grupos: [grupo({ tipo: 'formato', reels: [1, 2, 3] })], ventana: v })
    expect(olas).toHaveLength(0)
  })
})

describe('verificarGrupos — textos', () => {
  it('preguntasGente pasa por verificarCitas con los comentarios de la ola', () => {
    const v = [
      reel({ shortcode: 's1', cuenta: 'c1', comentarios: ['¿y esto cuándo arranca?'] }),
      ...argentinos(2, 2),
    ]
    const { olas } = correr({
      grupos: [grupo({
        reels: [1, 2, 3],
        preguntasGente: 'Preguntan "y esto cuándo arranca" y "cuánto me cobran de más".',
        titulo: 'T', resumen: 'R', adaptacionDiego: 'A',
      })],
      ventana: v,
    })
    expect(olas[0].preguntasGente).toBe('Preguntan "y esto cuándo arranca" y [cita no verificada].')
    expect(olas[0]).toMatchObject({ titulo: 'T', resumen: 'R', adaptacionDiego: 'A' })
  })
})

describe('verificarGrupos — fechas', () => {
  it('primeraVez/ultimaVez = min/max; cuentasUltimos3Dias = cuentas con reel de ≤3 días', () => {
    const v = [
      reel({ shortcode: 's1', cuenta: 'c1', publicadoAt: haceDias(6) }),
      reel({ shortcode: 's2', cuenta: 'c2', publicadoAt: haceDias(2) }),
      reel({ shortcode: 's3', cuenta: 'c3', publicadoAt: haceDias(0.5) }),
      reel({ shortcode: 's4', cuenta: 'c3', publicadoAt: haceDias(1) }),
      reel({ shortcode: 's5', cuenta: 'c4', publicadoAt: haceDias(4) }),
    ]
    const { olas } = correr({ grupos: [grupo({ reels: [1, 2, 3, 4, 5] })], ventana: v })
    expect(olas[0].primeraVez).toBe(haceDias(6))
    expect(olas[0].ultimaVez).toBe(haceDias(0.5))
    expect(olas[0].cuentasUltimos3Dias).toBe(2)
  })
})

describe('elegirEjemplos', () => {
  it('los 3 de mayor multiplicador, de cuentas distintas, null al final', () => {
    const rs = [
      reel({ shortcode: 'a', cuenta: 'x', multiplicador: 2 }),
      reel({ shortcode: 'b', cuenta: 'x', multiplicador: 9 }),
      reel({ shortcode: 'c', cuenta: 'y', multiplicador: null }),
      reel({ shortcode: 'd', cuenta: 'z', multiplicador: 5 }),
      reel({ shortcode: 'e', cuenta: 'w', multiplicador: 1 }),
    ]
    expect(elegirEjemplos(rs)).toEqual(['b', 'd', 'e'])
    expect(elegirEjemplos(rs, 5)).toEqual(['b', 'd', 'e', 'c'])
  })
})

describe('olasATerminar', () => {
  const decidida = (id: string, ultimaVez: string) => ({
    id, tipo: 'tema' as const, titulo: 't', resumen: 'r', preguntasGente: 'p', adaptacionDiego: 'a',
    shortcodes: [], ejemplos: [], cuentas: 3, primeraVez: ultimaVez, ultimaVez, cuentasUltimos3Dias: 0,
  })
  it('termina una activa no decidida con ultimaVez de más de `dias`; no una reciente', () => {
    const activas = [ola({ id: 'vieja', ultimaVez: haceDias(8) }), ola({ id: 'reciente', ultimaVez: haceDias(6) })]
    expect(olasATerminar(activas, [], AHORA, 7)).toEqual(['vieja'])
  })
  it('usa la ultimaVez decidida en esta corrida: un reel fresco la salva', () => {
    const activas = [ola({ id: 'ACT', ultimaVez: haceDias(8) })]
    expect(olasATerminar(activas, [decidida('ACT', haceDias(1))], AHORA, 7)).toEqual([])
  })
  it('una ultimaVez exactamente de `dias` NO se termina', () => {
    expect(olasATerminar([ola({ id: 'borde', ultimaVez: haceDias(7) })], [], AHORA, 7)).toEqual([])
  })
  it('una ola que la IA sigue citando solo con reels viejos o inválidos se termina', () => {
    const viejo = reel({ shortcode: 'v1', cuenta: 'c1', publicadoAt: haceDias(9) })
    const nuevoViejo = reel({ shortcode: 'n1', cuenta: 'c2', publicadoAt: haceDias(8) })
    const activa = ola({ id: 'ACT', shortcodes: ['v1'], ultimaVez: haceDias(9) })
    const { olas } = verificarGrupos({
      grupos: [grupo({ olaId: 'ACT', reels: [1, 99] })], ventana: [nuevoViejo],
      porCodigo: new Map([['v1', viejo]]), activas: [activa], ocultas: [],
      minCuentas: 3, dias: 7, ahora: AHORA,
    })
    expect(olas).toHaveLength(1)
    expect(olasATerminar([activa], olas, AHORA, 7)).toEqual(['ACT'])
  })
  it('una ola citada con un reel fresco no se termina', () => {
    const activa = ola({ id: 'ACT', shortcodes: [], ultimaVez: haceDias(9) })
    const { olas } = verificarGrupos({
      grupos: [grupo({ olaId: 'ACT', reels: [1] })], ventana: [reel({ shortcode: 'n1', publicadoAt: haceDias(1) })],
      porCodigo: new Map(), activas: [activa], ocultas: [], minCuentas: 3, dias: 7, ahora: AHORA,
    })
    expect(olasATerminar([activa], olas, AHORA, 7)).toEqual([])
  })
})
