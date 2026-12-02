// Verificación EN CÓDIGO de los grupos que propone la IA. La IA propone, el código decide:
// una ola falsa (una sola cuenta, o reels sin relación pegados) es la falla que hay que evitar.
// Funciones puras: nada de I/O ni de Date.now; la hora llega como `ahora`.
import { verificarCitas } from '../ia/analizar'
import type { GrupoIA, OlaGuardada, ReelVentana, TipoOla } from './tipos'

const DIA_MS = 86_400_000
const DIAS_RECIENTES = 3
const MAX_EJEMPLOS = 3

export interface OlaDecidida {
  id: string | null // null = nueva
  tipo: TipoOla
  titulo: string
  resumen: string
  preguntasGente: string
  adaptacionDiego: string
  shortcodes: string[]
  ejemplos: string[]
  cuentas: number
  primeraVez: string
  ultimaVez: string
  cuentasUltimos3Dias: number
}

const ms = (iso: string) => new Date(iso).getTime()
/** "@Ana", "ana " y "Ana" son la misma cuenta. */
const normalizarCuenta = (c: string) => c.replace(/^@/, '').trim().toLowerCase()
const cuentasDistintas = (reels: ReelVentana[]) => new Set(reels.map((r) => normalizarCuenta(r.cuenta))).size

/** Los n de mayor multiplicador, uno por cuenta; los sin medición (null) van últimos. */
export function elegirEjemplos(reels: ReelVentana[], n = MAX_EJEMPLOS): string[] {
  const orden = [...reels].sort((a, b) => (b.multiplicador ?? -Infinity) - (a.multiplicador ?? -Infinity))
  const vistas = new Set<string>()
  const elegidos: string[] = []
  for (const r of orden) {
    if (elegidos.length >= n) break
    if (vistas.has(r.cuenta)) continue
    vistas.add(r.cuenta)
    elegidos.push(r.shortcode)
  }
  return elegidos
}

/**
 * Ids de las activas cuyo reel más nuevo tiene más de `dias`. Si la ola se decidió en esta
 * corrida manda su `ultimaVez` recién calculada; si no, la guardada. Que la IA siga citando
 * una ola NO la salva: solo un reel fresco la mantiene viva.
 */
export function olasATerminar(activas: OlaGuardada[], decididas: OlaDecidida[], ahora: Date, dias: number): string[] {
  const corte = ahora.getTime() - dias * DIA_MS
  const decididaPorId = new Map(decididas.filter((d) => d.id !== null).map((d) => [d.id as string, d]))
  return activas
    .filter((o) => o.estado === 'activa' && ms(decididaPorId.get(o.id)?.ultimaVez ?? o.ultimaVez) < corte)
    .map((o) => o.id)
}

export function verificarGrupos(a: {
  grupos: GrupoIA[]
  ventana: ReelVentana[] // los reels numerados que se mandaron, en ese orden
  porCodigo: Map<string, ReelVentana> // ventana + los reels viejos de las activas
  activas: OlaGuardada[]
  ocultas: OlaGuardada[]
  minCuentas: number
  dias: number // olasDias de la config
  ahora: Date
}): { olas: OlaDecidida[]; descartes: string[] } {
  const descartes: string[] = []
  const olas: OlaDecidida[] = []
  const activasPorId = new Map(a.activas.filter((o) => o.estado === 'activa').map((o) => [o.id, o]))
  const usados = new Set<number>() // números ya tomados por un grupo anterior
  const olasUsadas = new Set<string>()
  const corteVentana = a.ahora.getTime() - a.dias * DIA_MS
  const corteRecientes = a.ahora.getTime() - DIAS_RECIENTES * DIA_MS

  for (const g of a.grupos) {
    const nombre = `"${g.titulo}"`

    // 1. Números: dentro de 1..N, sin repetir dentro del grupo ni con grupos anteriores.
    const reels: ReelVentana[] = []
    let fueraDeRango = 0
    let repetidos = 0
    for (const n of g.reels) {
      if (!Number.isInteger(n) || n < 1 || n > a.ventana.length) { fueraDeRango++; continue }
      if (usados.has(n)) { repetidos++; continue }
      usados.add(n)
      reels.push(a.ventana[n - 1])
    }
    if (fueraDeRango > 0) descartes.push(`Grupo ${nombre}: se ignoraron ${fueraDeRango} números que no son de la lista.`)
    if (repetidos > 0) descartes.push(`Grupo ${nombre}: ${repetidos} reels ya estaban en otro grupo (o repetidos) y se sacaron.`)

    // 2. ¿Es de una ola activa?
    let existente: OlaGuardada | null = null
    if (g.olaId !== null) {
      const activa = activasPorId.get(g.olaId)
      if (!activa) {
        descartes.push(`Grupo ${nombre}: el id de ola "${g.olaId}" no es de una ola activa; se lo trata como ola nueva.`)
      } else if (olasUsadas.has(activa.id)) {
        descartes.push(`Grupo ${nombre} descartado: la ola "${activa.id}" ya la había tomado otro grupo.`)
        continue
      } else {
        olasUsadas.add(activa.id)
        existente = activa
      }
    }

    // La ola existente mantiene su tipo; una nueva toma el que propone la IA.
    const tipo: TipoOla = existente ? existente.tipo : g.tipo
    // 3. Formato: solo valen los reels donde se vio el formato.
    const propios = tipo === 'formato' ? reels.filter((r) => r.formato) : reels

    const textos = (todos: ReelVentana[]) => ({
      titulo: g.titulo,
      resumen: g.resumen,
      adaptacionDiego: g.adaptacionDiego,
      preguntasGente: verificarCitas(g.preguntasGente, todos.flatMap((r) => r.comentarios)),
    })

    if (existente) {
      // 4a. Existente: se acumula, no se exige mínimo y nada se encoge. Un reel nuevo más
      // viejo que la ventana no se suma: estiraría una ola que ya se apagó.
      const nuevos = propios.filter((r) => ms(r.publicadoAt) >= corteVentana)
      const shortcodes = [...new Set([...existente.shortcodes, ...nuevos.map((r) => r.shortcode)])]
      const delGrupo = new Map(nuevos.map((r) => [r.shortcode, r]))
      const conocidos = shortcodes
        .map((s) => delGrupo.get(s) ?? a.porCodigo.get(s))
        .filter((r): r is ReelVentana => !!r)
      const fechas = conocidos.map((r) => r.publicadoAt)
      const ultimaVez = [...fechas, existente.ultimaVez].reduce((x, y) => (ms(y) > ms(x) ? y : x))
      const primeraVez = fechas.length ? fechas.reduce((x, y) => (ms(y) < ms(x) ? y : x)) : existente.ultimaVez
      const ejemplos = elegirEjemplos(conocidos)
      olas.push({
        id: existente.id,
        tipo,
        ...textos(conocidos),
        shortcodes,
        ejemplos: ejemplos.length ? ejemplos : existente.ejemplos,
        cuentas: Math.max(existente.cuentas, cuentasDistintas(conocidos)),
        primeraVez,
        ultimaVez,
        cuentasUltimos3Dias: cuentasDistintas(conocidos.filter((r) => ms(r.publicadoAt) >= corteRecientes)),
      })
      continue
    }

    // 4b. Nueva: el mínimo se cuenta solo con reels dentro de la ventana de `dias`.
    const enVentana = propios.filter((r) => ms(r.publicadoAt) >= corteVentana)
    const cuentasVentana = cuentasDistintas(enVentana)
    if (cuentasVentana < a.minCuentas) {
      descartes.push(`Grupo ${nombre} descartado: tiene ${cuentasVentana} cuentas distintas en los últimos ${a.dias} días y hacen falta ${a.minCuentas}.`)
      continue
    }
    if (tipo === 'tema') {
      const argentinas = cuentasDistintas(enVentana.filter((r) => r.categoria === 'inmobiliario_ar'))
      if (argentinas < a.minCuentas) {
        descartes.push(`Grupo ${nombre} descartado: solo ${argentinas} cuentas inmobiliarias argentinas en los últimos ${a.dias} días y hacen falta ${a.minCuentas}.`)
        continue
      }
    }

    // 5. Una nueva que repite más de la mitad de una oculta no vuelve.
    const shortcodes = propios.map((r) => r.shortcode)
    const pisada = a.ocultas.find((o) => {
      const set = new Set(o.shortcodes)
      return shortcodes.filter((s) => set.has(s)).length / shortcodes.length > 0.5
    })
    if (pisada) {
      descartes.push(`Grupo ${nombre} descartado: comparte más de la mitad de sus reels con la ola oculta "${pisada.titulo}" (${pisada.id}).`)
      continue
    }

    const fechas = propios.map((r) => r.publicadoAt)
    olas.push({
      id: null,
      tipo,
      ...textos(propios),
      shortcodes,
      ejemplos: elegirEjemplos(propios),
      cuentas: cuentasDistintas(propios),
      primeraVez: fechas.reduce((x, y) => (ms(y) < ms(x) ? y : x)),
      ultimaVez: fechas.reduce((x, y) => (ms(y) > ms(x) ? y : x)),
      cuentasUltimos3Dias: cuentasDistintas(propios.filter((r) => ms(r.publicadoAt) >= corteRecientes)),
    })
  }

  return { olas, descartes }
}
