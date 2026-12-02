import { describe, expect, it } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { configDesdeFilas, cuentaComoVisto, cuentasParaRevisar, diaBA, DIAS_REINTENTO_ERROR, marcarVisto, semanaPublicada, vistos, ordenarCuentas, rotarBusquedas, soloMetricas, upsertVideoRef, guardarClasificado, completarFormato, leerVentana, leerClasificados, refsConVideo, leerOlas, guardarOla, terminarOlas, terminadoHoy, yaCorrioHoy, type CuentaARevisar } from './db'

describe('diaBA', () => {
  it('usa el día de Buenos Aires, no el UTC', () => {
    // 01:30 UTC del 29 = 22:30 del 28 en Buenos Aires.
    expect(diaBA(new Date('2026-11-29T01:30:00Z'))).toBe('2026-11-28')
    expect(diaBA(new Date('2026-11-29T03:30:00Z'))).toBe('2026-11-29')
  })
})

describe('configDesdeFilas', () => {
  const filas = [
    ['multiplicador_min', 3], ['dias_max', 30], ['vistas_min', 20000], ['reels_base', 24], ['dias_maduro', 3],
    ['puntaje_min', 6], ['tope_diario', 10], ['tope_cuentas', 25], ['tope_reels', 300],
    ['olas_dias', 7], ['olas_min_cuentas', 3],
  ].map(([clave, valor]) => ({ clave: clave as string, valor }))
  it('mapea las claves de radar_config', () => {
    expect(configDesdeFilas(filas)).toEqual({
      multiplicadorMin: 3, diasMax: 30, vistasMin: 20000, reelsBase: 24, diasMaduro: 3,
      puntajeMin: 6, topeDiario: 10, topeCuentas: 25, topeReels: 300, olasDias: 7, olasMinCuentas: 3,
    })
  })
  it('sin olas_dias es error, no un default', () => {
    expect(() => configDesdeFilas(filas.filter((f) => f.clave !== 'olas_dias'))).toThrow('radar_config: falta o no es número la clave "olas_dias"')
  })
  it('una clave faltante es error, nunca un default mudo', () => {
    expect(() => configDesdeFilas(filas.filter((f) => f.clave !== 'tope_diario'))).toThrow(/tope_diario/)
  })
})

describe('ordenarCuentas', () => {
  const c = (usuario: string, origen: CuentaARevisar['origen'], rubro: CuentaARevisar['rubro'], ultima: string | null, creada: string | null = null): CuentaARevisar => ({
    usuario, origen, rubro, vecesRevisada: 0, destacados: 0, ultimaRevisionAt: ultima, creadaAt: creada,
  })
  it('las nunca revisadas se desempatan por orden de llegada (FIFO), no por nombre', () => {
    const orden = ordenarCuentas([
      c('aaa-nueva', 'explorar', 'otro', null, '2026-11-20T00:00:00Z'),
      c('zzz-vieja', 'explorar', 'otro', null, '2026-11-01T00:00:00Z'),
      c('mmm', 'busqueda', 'otro', null, '2026-11-10T00:00:00Z'),
    ]).map((x) => x.usuario)
    expect(orden).toEqual(['zzz-vieja', 'mmm', 'aaa-nueva'])
  })
  it('semillas, después inmobiliarias, y la revisada hace más tiempo primero', () => {
    const orden = ordenarCuentas([
      c('otra', 'explorar', 'otro', null),
      c('inmo-reciente', 'busqueda', 'inmobiliario', '2026-11-27T00:00:00Z'),
      c('semilla-reciente', 'semilla', 'inmobiliario', '2026-11-27T00:00:00Z'),
      c('inmo-nunca', 'busqueda', 'inmobiliario', null),
      c('semilla-vieja', 'semilla', 'inmobiliario', '2026-11-01T00:00:00Z'),
    ]).map((x) => x.usuario)
    expect(orden).toEqual(['semilla-vieja', 'semilla-reciente', 'inmo-nunca', 'inmo-reciente', 'otra'])
  })
})

describe('rotarBusquedas', () => {
  it('toma n desde el cursor y da la vuelta', () => {
    expect(rotarBusquedas(['a', 'b', 'c', 'd', 'e'], 3, 3)).toEqual({ elegidos: ['d', 'e', 'a'], siguiente: 1 })
  })
  it('con menos términos que n, cada uno una vez', () => {
    expect(rotarBusquedas(['a', 'b'], 7, 6)).toEqual({ elegidos: ['b', 'a'], siguiente: 1 })
  })
  it('sin términos no hace nada', () => {
    expect(rotarBusquedas([], 4, 6)).toEqual({ elegidos: [], siguiente: 0 })
  })
})

describe('soloMetricas', () => {
  it('nunca lleva estado_uso, oculta, guion ni análisis', () => {
    const m = soloMetricas({ vistas: 1, likes: 2, comentarios: 3, multiplicador: 4, baseline_cuenta: 'b', seguidores: 5, estado_uso: 'x', oculta: false, guion: 'g', por_que: 'p' })
    expect(Object.keys(m).sort()).toEqual(['baseline_cuenta', 'comentarios', 'likes', 'multiplicador', 'seguidores', 'updated_at', 'vistas'])
  })
})

/** Doble mínimo del query builder: registra cada operación y devuelve lo que se le pida. */
function sbFalso(respuestas: { maybeSingle?: unknown; select?: unknown[] }) {
  const ops: Array<{ tabla: string; op: string; arg?: unknown; args: unknown[] }> = []
  const builder = (tabla: string) => {
    const b: Record<string, unknown> = {}
    const encadenar = (op: string) => (...args: unknown[]) => {
      ops.push({ tabla, op, arg: args[0], args })
      return b
    }
    for (const op of ['select', 'eq', 'in', 'order', 'limit', 'update', 'insert', 'upsert', 'gte', 'neq', 'not']) b[op] = encadenar(op)
    b.maybeSingle = async () => ({ data: respuestas.maybeSingle ?? null, error: null })
    b.then = (ok: (v: unknown) => unknown) => ok({ data: respuestas.select ?? [], error: null })
    return b
  }
  return { sb: { from: builder } as unknown as SupabaseClient, ops }
}

describe('upsertVideoRef', () => {
  const fila = { ig_shortcode: 'ABC12', vistas: 9, tema: 'nuevo análisis', estado_uso: 'sin_usar', oculta: false }
  it('si no existe, inserta la fila completa', async () => {
    const { sb, ops } = sbFalso({ maybeSingle: null })
    expect(await upsertVideoRef(fila, sb)).toBe('insertada')
    expect(ops.find((o) => o.op === 'insert')?.arg).toEqual(fila)
    expect(ops.some((o) => o.op === 'update')).toBe(false)
  })
  it('si existe, actualiza SOLO las métricas', async () => {
    const { sb, ops } = sbFalso({ maybeSingle: { id: 'fila-1' } })
    expect(await upsertVideoRef(fila, sb)).toBe('actualizada')
    const upd = ops.find((o) => o.op === 'update')?.arg as Record<string, unknown>
    expect(Object.keys(upd).sort()).toEqual(['updated_at', 'vistas'])
    expect(ops.some((o) => o.op === 'insert')).toBe(false)
  })
})

describe('guardarClasificado', () => {
  const f = {
    shortcode: 'ABC12',
    cuenta: '@ana',
    clas: { categoria: 'inmobiliario_ar' as const, tema: 'impuestos' as const, puntaje: 8, razon: 'r', temaDetalle: 'suba de sellos en PBA' },
    multiplicador: 4.567,
    vistas: 12000,
    publicadoAt: '2026-11-30T12:00:00Z',
    comentarios: Array.from({ length: 15 }, (_, i) => `c${i}`),
  }
  it('hace upsert por ig_shortcode con la cuenta sin @, multiplicador a 2 decimales y 10 comentarios', async () => {
    const { sb, ops } = sbFalso({})
    await guardarClasificado(f, sb)
    const op = ops.find((o) => o.op === 'upsert')!
    expect(op.tabla).toBe('radar_clasificados')
    expect(op.args[1]).toEqual({ onConflict: 'ig_shortcode' })
    const fila = op.arg as Record<string, unknown>
    expect(fila).toMatchObject({
      ig_shortcode: 'ABC12', cuenta: 'ana', categoria: 'inmobiliario_ar', tema_categoria: 'impuestos',
      tema_detalle: 'suba de sellos en PBA', puntaje: 8, multiplicador: 4.57, vistas: 12000, publicado_at: '2026-11-30T12:00:00Z',
    })
    expect((fila.comentarios as string[]).length).toBe(10)
    expect(typeof fila.clasificado_at).toBe('string')
  })
  it('un multiplicador null queda null', async () => {
    const { sb, ops } = sbFalso({})
    await guardarClasificado({ ...f, multiplicador: null }, sb)
    expect((ops.find((o) => o.op === 'upsert')!.arg as Record<string, unknown>).multiplicador).toBeNull()
  })
})

describe('completarFormato', () => {
  it('actualiza solo el formato de ese shortcode', async () => {
    const { sb, ops } = sbFalso({})
    await completarFormato('ABC12', 'pizarra', sb)
    expect(ops.find((o) => o.op === 'update')).toMatchObject({ tabla: 'radar_clasificados', arg: { formato: 'pizarra' } })
    expect(ops.find((o) => o.op === 'eq')?.args).toEqual(['ig_shortcode', 'ABC12'])
  })
})

describe('yaCorrioHoy', () => {
  it('compara contra el día de Buenos Aires', async () => {
    // Corrida a las 23:00 del 27 en BA (02:00 UTC del 28); "ahora" es el 28 a la mañana en BA.
    const { sb } = sbFalso({ select: [{ estado: 'ok', inicio: '2026-11-28T02:00:00Z' }] })
    expect(await yaCorrioHoy(new Date('2026-11-28T12:00:00Z'), sb)).toBe(false)
    const { sb: sb2 } = sbFalso({ select: [{ estado: 'ok', inicio: '2026-11-28T11:00:00Z' }] })
    expect(await yaCorrioHoy(new Date('2026-11-28T12:00:00Z'), sb2)).toBe(true)
  })
  it('lee solo las corridas desde la medianoche de Buenos Aires', async () => {
    const { sb, ops } = sbFalso({ select: [] })
    await yaCorrioHoy(new Date('2026-11-28T12:00:00Z'), sb)
    expect(ops.find((o) => o.op === 'gte')?.args).toEqual(['inicio', '2026-11-28T03:00:00.000Z'])
  })
})

describe('terminadoHoy (los reintentos de cada hora)', () => {
  it('una corrida ok, parcial o frenada por Instagram cierra el día', () => {
    expect(terminadoHoy(['error', 'ok'])).toBe(true)
    expect(terminadoHoy(['parcial'])).toBe(true)
    // Si Instagram frenó, reintentar cada hora sería insistirle: se espera a mañana.
    expect(terminadoHoy(['frenada_por_instagram'])).toBe(true)
  })
  it('con errores sueltos se reintenta, hasta 3 por día', () => {
    expect(terminadoHoy([])).toBe(false)
    expect(terminadoHoy(['error', 'error'])).toBe(false)
    expect(terminadoHoy(['error', 'error', 'error'])).toBe(true)
  })
  it('una corrida que quedó "corriendo" (proceso muerto) no frena el reintento', () => {
    expect(terminadoHoy(['corriendo'])).toBe(false)
  })
})

describe('cuentasParaRevisar', () => {
  /** Doble que registra la cadena de cada consulta y responde por grupo. */
  function sbCuentas(porGrupo: Record<string, Array<Record<string, unknown>>>) {
    const consultas: Array<Array<[string, unknown[]]>> = []
    const sb = {
      from: () => {
        const cadena: Array<[string, unknown[]]> = []
        consultas.push(cadena)
        const b: Record<string, unknown> = {}
        for (const op of ['select', 'eq', 'lt', 'or', 'order', 'limit']) {
          b[op] = (...args: unknown[]) => {
            cadena.push([op, args])
            return b
          }
        }
        b.then = (ok: (v: unknown) => unknown) => {
          const grupo = cadena.some(([op, a]) => op === 'eq' && a[0] === 'origen')
            ? 'semilla'
            : cadena.some(([op, a]) => op === 'eq' && a[0] === 'rubro')
              ? 'inmobiliario'
              : 'otro'
          const limite = cadena.find(([op]) => op === 'limit')![1][0] as number
          return ok({ data: (porGrupo[grupo] ?? []).slice(0, limite), error: null })
        }
        return b
      },
    } as unknown as SupabaseClient
    return { sb, consultas }
  }
  const fila = (usuario: string) => ({ usuario, origen: null, rubro: null, veces_revisada: 0, destacados: 0, ultima_revision_at: null, created_at: null })

  it('semillas → inmobiliarias → otras, con orden y límite en la consulta, llenando el tope', async () => {
    const { sb, consultas } = sbCuentas({
      semilla: [fila('s1'), fila('s2')],
      inmobiliario: [fila('i1'), fila('i2')],
      otro: [fila('o1'), fila('o2'), fila('o3')],
    })
    const r = await cuentasParaRevisar(5, sb)
    expect(r.map((c) => c.usuario)).toEqual(['s1', 's2', 'i1', 'i2', 'o1'])
    expect(consultas).toHaveLength(3) // 2 semillas < techo de 3: no hay más que pedir
    for (const q of consultas) {
      expect(q).toContainEqual(['eq', ['activa', true]])
      expect(q).toContainEqual(['lt', ['descartes_manuales', 3]])
      expect(q).toContainEqual(['order', ['ultima_revision_at', { ascending: true, nullsFirst: true }]])
      expect(q).toContainEqual(['order', ['created_at', { ascending: true }]])
    }
    expect(consultas.map((q) => q.find(([op]) => op === 'limit')![1][0])).toEqual([3, 3, 1])
  })

  it('si las semillas llenan el tope, no consulta los otros grupos', async () => {
    const { sb, consultas } = sbCuentas({ semilla: [fila('s1'), fila('s2'), fila('s3')] })
    expect((await cuentasParaRevisar(1, sb)).map((c) => c.usuario)).toEqual(['s1'])
    expect(consultas).toHaveLength(1)
  })

  const muchas = (p: string, n: number) => Array.from({ length: n }, (_, i) => fila(`${p}${i + 1}`))

  it('las semillas se llevan como mucho ceil(60 % del tope): el resto es para las descubiertas', async () => {
    const { sb, consultas } = sbCuentas({ semilla: muchas('s', 30), inmobiliario: muchas('i', 20), otro: muchas('o', 5) })
    const r = await cuentasParaRevisar(25, sb)
    expect(r).toHaveLength(25)
    expect(r.filter((c) => c.usuario.startsWith('s'))).toHaveLength(15)
    expect(r.map((c) => c.usuario).slice(15)).toEqual(muchas('i', 10).map((f) => f.usuario))
    expect(consultas.map((q) => q.find(([op]) => op === 'limit')![1][0])).toEqual([15, 10])
  })

  it('si las descubiertas no llenan su parte, el sobrante vuelve a las semillas', async () => {
    const { sb, consultas } = sbCuentas({ semilla: muchas('s', 30), inmobiliario: muchas('i', 3), otro: muchas('o', 2) })
    const r = await cuentasParaRevisar(25, sb)
    expect(r.map((c) => c.usuario)).toEqual([
      ...muchas('s', 15).map((f) => f.usuario),
      'i1', 'i2', 'i3', 'o1', 'o2',
      's16', 's17', 's18', 's19', 's20',
    ])
    expect(consultas).toHaveLength(4)
    expect(consultas.map((q) => q.find(([op]) => op === 'limit')![1][0])).toEqual([15, 10, 7, 20])
  })

  it('con pocas semillas no hay cuarta consulta aunque sobre lugar', async () => {
    const { sb, consultas } = sbCuentas({ semilla: muchas('s', 4), inmobiliario: muchas('i', 2) })
    expect((await cuentasParaRevisar(25, sb)).map((c) => c.usuario)).toEqual(['s1', 's2', 's3', 's4', 'i1', 'i2'])
    expect(consultas).toHaveLength(3)
  })
})

describe('vistos y el reintento de errores', () => {
  const AHORA = new Date('2026-11-28T12:00:00Z')
  const hace = (d: number) => new Date(AHORA.getTime() - d * 86_400_000).toISOString()
  it('publicado / descartado / bajo umbral cuentan como vistos siempre', () => {
    for (const resultado of ['publicado', 'descartado_relevancia', 'bajo_umbral']) {
      expect(cuentaComoVisto({ resultado, visto_at: hace(0) }, AHORA)).toBe(true)
    }
  })
  it(`un error reciente NO es visto (se reintenta); pasados ${DIAS_REINTENTO_ERROR} días se abandona`, () => {
    expect(cuentaComoVisto({ resultado: 'error', visto_at: hace(1) }, AHORA)).toBe(false)
    expect(cuentaComoVisto({ resultado: 'error', visto_at: hace(DIAS_REINTENTO_ERROR - 0.5) }, AHORA)).toBe(false)
    expect(cuentaComoVisto({ resultado: 'error', visto_at: hace(DIAS_REINTENTO_ERROR + 0.5) }, AHORA)).toBe(true)
  })
  it('vistos() filtra con esa regla', async () => {
    const { sb } = sbFalso({
      select: [
        { ig_shortcode: 'A', resultado: 'publicado', visto_at: hace(0) },
        { ig_shortcode: 'B', resultado: 'error', visto_at: hace(2) },
        { ig_shortcode: 'C', resultado: 'error', visto_at: hace(30) },
      ],
    })
    expect([...(await vistos(['A', 'B', 'C'], sb, AHORA))].sort()).toEqual(['A', 'C'])
  })
  it('un error repetido NO renueva visto_at (el plazo corre desde el primero)', async () => {
    const { sb, ops } = sbFalso({ maybeSingle: { resultado: 'error' } })
    await marcarVisto({ shortcode: 'B', cuenta: 'ana', multiplicador: 4, resultado: 'error', motivo: 'otra vez', runId: 'r2' }, sb)
    const upd = ops.find((o) => o.op === 'update')?.arg as Record<string, unknown>
    expect(upd).toEqual({ motivo: 'otra vez', run_id: 'r2' })
    expect(ops.some((o) => o.op === 'upsert')).toBe(false)
  })
  it('el primer error sí se escribe con visto_at', async () => {
    const { sb, ops } = sbFalso({ maybeSingle: null })
    await marcarVisto({ shortcode: 'B', cuenta: 'ana', multiplicador: 4, resultado: 'error', motivo: 'x', runId: 'r1' }, sb)
    const up = ops.find((o) => o.op === 'upsert')?.arg as Record<string, unknown>
    expect(up.resultado).toBe('error')
    expect(typeof up.visto_at).toBe('string')
  })
})

describe('semanaPublicada', () => {
  it('el 80 % es solo inmobiliario_ar; otro país va con los otros formatos', async () => {
    const { sb, ops } = sbFalso({})
    await semanaPublicada(new Date('2026-11-28T12:00:00Z'), sb)
    const ins = ops.filter((o) => o.op === 'in').map((o) => o.args[1])
    expect(ins).toEqual([['inmobiliario_ar'], ['inmobiliario_otro_pais', 'formato_otro_rubro']])
  })
})

describe('olas en la base', () => {
  const filaClas = (sc: string, extra: Record<string, unknown> = {}) => ({
    ig_shortcode: sc, cuenta: '@Ana', categoria: 'inmobiliario_ar', tema_categoria: 'impuestos', tema_detalle: 'sellos',
    multiplicador: '4.5', vistas: '12000', publicado_at: '2026-11-30T12:00:00Z', comentarios: ['a', 3, 'b'], formato: null, ...extra,
  })

  it('leerVentana filtra no_sirve y la fecha, ordena de más nueva a más vieja y limita', async () => {
    const { sb, ops } = sbFalso({ select: [filaClas('A1')] })
    const desde = new Date('2026-11-24T00:00:00Z')
    const r = await leerVentana(desde, sb)
    expect(ops.find((o) => o.op === 'neq')?.args).toEqual(['categoria', 'no_sirve'])
    // Sin tema concreto el reel no sirve para agrupar: se deja afuera de la ventana.
    expect(ops.filter((o) => o.op === 'neq').map((o) => o.args)).toContainEqual(['tema_detalle', ''])
    expect(ops.find((o) => o.op === 'gte')?.args).toEqual(['publicado_at', desde.toISOString()])
    expect(ops.find((o) => o.op === 'order')?.args).toEqual(['publicado_at', { ascending: false }])
    expect(ops.find((o) => o.op === 'limit')?.arg).toBe(200)
    expect(r).toEqual([{
      shortcode: 'A1', cuenta: 'ana', categoria: 'inmobiliario_ar', temaCategoria: 'impuestos', temaDetalle: 'sellos',
      multiplicador: 4.5, vistas: 12000, publicadoAt: '2026-11-30T12:00:00Z', comentarios: ['a', 'b'], formato: null,
    }])
  })

  it('el mapeo deja null los numéricos null y [] si comentarios no es lista', async () => {
    const { sb } = sbFalso({ select: [filaClas('A1', { multiplicador: null, vistas: null, comentarios: null })] })
    const [r] = await leerVentana(new Date(), sb)
    expect(r.multiplicador).toBeNull()
    expect(r.vistas).toBeNull()
    expect(r.comentarios).toEqual([])
  })

  it('refsConVideo: solo referencias del radar con video guardado, por lotes de 100', async () => {
    const { sb, ops } = sbFalso({ select: [{ ig_shortcode: 'S1' }] })
    const r = await refsConVideo(Array.from({ length: 150 }, (_, i) => `S${i}`), sb)
    expect(r).toEqual(new Set(['S1']))
    expect(ops.filter((o) => o.op === 'in')).toHaveLength(2)
    expect(ops.filter((o) => o.op === 'eq').map((o) => o.args)).toContainEqual(['fuente', 'radar'])
    expect(ops.filter((o) => o.op === 'not').map((o) => o.args)).toContainEqual(['video_storage_path', 'is', null])
    expect(ops.every((o) => o.tabla === 'video_refs')).toBe(true)
    const vacio = sbFalso({})
    expect(await refsConVideo([], vacio.sb)).toEqual(new Set())
    expect(vacio.ops).toHaveLength(0)
  })

  it('leerClasificados va por lotes de 100 y no consulta con la lista vacía', async () => {
    const { sb, ops } = sbFalso({ select: [] })
    await leerClasificados(Array.from({ length: 250 }, (_, i) => `S${i}`), sb)
    expect(ops.filter((o) => o.op === 'in')).toHaveLength(3)
    const vacio = sbFalso({})
    expect(await leerClasificados([], vacio.sb)).toEqual([])
    expect(vacio.ops).toHaveLength(0)
  })

  it('leerOlas filtra por estado y mapea', async () => {
    const { sb, ops } = sbFalso({ select: [{ id: 'o1', tipo: 'tema', titulo: 'T', resumen: 'R', estado: 'activa', shortcodes: null, ejemplos: ['x'], cuentas: 4, ultima_vez: '2026-11-30T00:00:00Z' }] })
    const r = await leerOlas(['activa', 'oculta'], sb)
    expect(ops.find((o) => o.op === 'in')?.args).toEqual(['estado', ['activa', 'oculta']])
    expect(r).toEqual([{ id: 'o1', tipo: 'tema', titulo: 'T', resumen: 'R', estado: 'activa', shortcodes: [], ejemplos: ['x'], cuentas: 4, ultimaVez: '2026-11-30T00:00:00Z' }])
  })

  const decidida = {
    id: null as string | null, tipo: 'tema' as const, titulo: 'T', resumen: 'R', preguntasGente: 'P', adaptacionDiego: 'A',
    shortcodes: ['A1'], ejemplos: ['A1'], cuentas: 3, primeraVez: '2026-11-28T00:00:00Z', ultimaVez: '2026-11-30T00:00:00Z', cuentasUltimos3Dias: 2,
  }

  it('guardarOla sin id inserta activa y devuelve el id nuevo', async () => {
    const { sb, ops } = sbFalso({ select: [{ id: 'nueva-1' }] })
    expect(await guardarOla(decidida, 'run-1', sb)).toBe('nueva-1')
    const fila = ops.find((o) => o.op === 'insert')!.arg as Record<string, unknown>
    expect(fila).toMatchObject({
      estado: 'activa', run_id: 'run-1', preguntas_gente: 'P', adaptacion_diego: 'A', primera_vez: '2026-11-28T00:00:00Z',
      ultima_vez: '2026-11-30T00:00:00Z', cuentas_ultimos_3_dias: 2, shortcodes: ['A1'],
    })
    expect(typeof fila.updated_at).toBe('string')
    expect(ops.some((o) => o.op === 'update')).toBe(false)
  })

  it('guardarOla con id actualiza filtrando por estado activa, y devuelve el id aunque no matchee', async () => {
    const { sb, ops } = sbFalso({ select: [] })
    expect(await guardarOla({ ...decidida, id: 'o1' }, 'run-1', sb)).toBe('o1')
    expect(ops.filter((o) => o.op === 'eq').map((o) => o.args)).toEqual([['id', 'o1'], ['estado', 'activa']])
    const fila = ops.find((o) => o.op === 'update')!.arg as Record<string, unknown>
    expect(typeof fila.updated_at).toBe('string')
    expect(ops.some((o) => o.op === 'insert')).toBe(false)
  })

  it('terminarOlas actualiza solo las activas y con lista vacía no llama a la base', async () => {
    const { sb, ops } = sbFalso({})
    await terminarOlas(['o1', 'o2'], sb)
    expect((ops.find((o) => o.op === 'update')!.arg as Record<string, unknown>).estado).toBe('terminada')
    expect(ops.find((o) => o.op === 'eq')?.args).toEqual(['estado', 'activa'])
    const vacio = sbFalso({})
    await terminarOlas([], vacio.sb)
    expect(vacio.ops).toHaveLength(0)
  })
})
