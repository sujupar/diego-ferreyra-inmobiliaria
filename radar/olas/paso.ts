// Paso "olas" de la corrida diaria: agrupa los reels clasificados de la ventana en tendencias,
// las verifica en código, baja los ejemplos nuevos y recién al final escribe.
//
// Reglas:
// - Todo se calcula ANTES de escribir (lecturas, IA, verificación, descargas). Si algo de eso
//   tira, no se tocó ninguna ola: la corrida decide qué hacer con el error (queda parcial).
// - Con menos de `olasMinCuentas` cuentas distintas en la ventana no se llama a la IA, pero las
//   activas que se apagaron se terminan igual.
// - Un ejemplo que ya estaba en la ola guardada o que ya está en video_refs como referencia del
//   radar con video guardado no se baja. Uno que
//   falla al bajar se saca de los ejemplos de esa ola y el resto sigue. Un freno de Instagram,
//   en cambio, corta el paso entero: no se insiste contra Instagram.
// - En seco: se llama a la IA y se imprime lo que se haría; no se baja ni se escribe nada.
import { dirname } from 'node:path'
import type * as dbReal from '../db'
import { BloqueoInstagram } from '../instagram/bloqueo'
import type { ConfigRadar } from '../tipos'
import type { GrupoIA, OlaGuardada, ReelVentana } from './tipos'
import { olasATerminar, verificarGrupos, type OlaDecidida } from './verificar'

const DIA_MS = 86_400_000
/** El tope de leerVentana (LIMITE_VENTANA en db.ts). */
const TOPE_VENTANA = 200

export type DbOlas = Pick<
  typeof dbReal,
  'leerVentana' | 'leerClasificados' | 'leerOlas' | 'guardarOla' | 'terminarOlas' | 'refsConVideo'
>

export interface ArgsPasoOlas {
  db: DbOlas
  agrupar(reels: ReelVentana[], activas: OlaGuardada[], ocultas: OlaGuardada[], minCuentas: number): Promise<GrupoIA[]>
  bajarYSubir(shortcode: string, cookiesPath: string): Promise<{ videoPath: string; portadaPath: string | null; mp4Local: string }>
  borrar(ruta: string): void
  /** Archivo de cookies de Instagram para yt-dlp (se crea una vez y se reusa). */
  obtenerCookies(): Promise<string>
  cfg: ConfigRadar
  runId: string
  seco: boolean
  ahora: Date
  log(m: string): void
}

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const normalizarCuenta = (c: string) => c.replace(/^@/, '').trim().toLowerCase()

export async function pasoOlas(a: ArgsPasoOlas): Promise<{ guardadas: number; terminadas: number }> {
  const { db, cfg, log } = a
  const ventana = await db.leerVentana(new Date(a.ahora.getTime() - cfg.olasDias * DIA_MS))
  if (ventana.length >= TOPE_VENTANA) log(`olas: la ventana llegó al tope de ${TOPE_VENTANA} reels; los más viejos quedan afuera`)
  const activas = await db.leerOlas(['activa'])
  const ocultas = await db.leerOlas(['oculta'])

  // Los reels viejos de las activas (fuera de la ventana) también hacen falta: primera_vez,
  // cuentas y ejemplos se calculan sobre la ola entera.
  const porCodigo = new Map(ventana.map((r) => [r.shortcode, r]))
  const faltan = [...new Set(activas.flatMap((o) => o.shortcodes))].filter((s) => !porCodigo.has(s))
  if (faltan.length) for (const r of await db.leerClasificados(faltan)) porCodigo.set(r.shortcode, r)

  const cuentas = new Set(ventana.map((r) => normalizarCuenta(r.cuenta))).size
  let grupos: GrupoIA[] = []
  if (cuentas < cfg.olasMinCuentas) {
    log(`olas: ${cuentas} cuentas distintas en los últimos ${cfg.olasDias} días (hacen falta ${cfg.olasMinCuentas}): no se consulta a la IA`)
  } else {
    grupos = await a.agrupar(ventana, activas, ocultas, cfg.olasMinCuentas)
  }

  const { olas, descartes } = verificarGrupos({
    grupos,
    ventana,
    porCodigo,
    activas,
    ocultas,
    minCuentas: cfg.olasMinCuentas,
    dias: cfg.olasDias,
    ahora: a.ahora,
  })
  for (const d of descartes) log(`olas: ${d}`)
  const aTerminar = olasATerminar(activas, olas, a.ahora, cfg.olasDias)
  const nombreActiva = new Map(activas.map((o) => [o.id, o.titulo]))

  for (const o of olas) log(`OLA ${o.id === null ? 'nueva' : 'existente'} "${o.titulo}" — ${o.cuentas} cuentas`)
  if (a.seco) {
    for (const id of aTerminar) log(`  TERMINARÍA la ola "${nombreActiva.get(id) ?? id}"`)
    return { guardadas: 0, terminadas: 0 }
  }

  const listas = await bajarEjemplos(a, olas, activas)

  // ---- recién acá se escribe ----
  for (const o of listas) await db.guardarOla(o, a.runId)
  await db.terminarOlas(aTerminar)
  return { guardadas: listas.length, terminadas: aTerminar.length }
}

/**
 * Baja (una sola vez) los ejemplos que no están ni en la ola guardada ni en video_refs con video, y
 * devuelve las olas con los ejemplos que fallaron quitados. No escribe nada en la base.
 */
async function bajarEjemplos(a: ArgsPasoOlas, olas: OlaDecidida[], activas: OlaGuardada[]): Promise<OlaDecidida[]> {
  const guardados = new Map(activas.map((o) => [o.id, new Set(o.ejemplos)]))
  const yaEstaba = (o: OlaDecidida, s: string) => o.id !== null && !!guardados.get(o.id)?.has(s)

  const candidatos = [...new Set(olas.flatMap((o) => o.ejemplos.filter((s) => !yaEstaba(o, s))))]
  const enRefs = candidatos.length ? await a.db.refsConVideo(candidatos) : new Set<string>()
  const aBajar = candidatos.filter((s) => !enRefs.has(s))

  const fallados = new Set<string>()
  if (aBajar.length) {
    const cookies = await a.obtenerCookies()
    for (const s of aBajar) {
      try {
        const medios = await a.bajarYSubir(s, cookies)
        a.borrar(dirname(medios.mp4Local))
      } catch (e) {
        if (e instanceof BloqueoInstagram) throw e
        fallados.add(s)
        a.log(`olas: no se pudo bajar el ejemplo ${s} (${msg(e)}): queda fuera de los ejemplos`)
      }
    }
  }

  // Solo se sacan los que se intentaron bajar y fallaron: uno que ya estaba en la ola guardada
  // nunca se tocó y queda.
  return olas.map((o) => (o.ejemplos.some((s) => fallados.has(s) && !yaEstaba(o, s))
    ? { ...o, ejemplos: o.ejemplos.filter((s) => !fallados.has(s) || yaEstaba(o, s)) }
    : o))
}
