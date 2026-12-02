// La corrida diaria del radar, de punta a punta:
// candado → ¿ya corrió hoy? → corrida → Instagram → descubrir cuentas → medir cada cuenta
// contra su mediana → clasificar candidatos con IA → mezcla 80/20 → bajar/subir + análisis
// a fondo → video_refs → olas (tendencias) → limpieza de retención → cerrar la corrida.
//
// Reglas que manda este archivo (no los módulos de abajo):
// - Un freno de Instagram (BloqueoInstagram) para TODO, en cualquier paso. No se reintenta.
// - Un reel que falla (descarga, JSON de la IA, subida) queda `error` en radar_vistos y la
//   corrida sigue; al final queda `parcial`. Un `error` NO cuenta como visto durante
//   DIAS_REINTENTO_ERROR (db.ts): las corridas siguientes lo reintentan.
// - Cortacircuito de IA: tras UMBRAL_FALLAS_IA fallas SEGUIDAS de Claude se dejan de clasificar
//   y de publicar reels (lo que queda se mira mañana). Si hubo candidatos y TODAS las llamadas
//   a la IA fallaron, la corrida cierra `error` en el paso `ia` para que el vigilante avise.
// - Una cuenta que falla (sin ser un freno) igual cuenta como revisada: no se queda primera
//   en la cola para siempre.
// - Presupuesto de IA del plan de Julian: como mucho MAX_CLASIFICACIONES por corrida; los
//   candidatos que no entran NO se marcan vistos (los mira la corrida siguiente).
// - En seco no se escribe NADA en Supabase ni se sube nada: solo se imprime lo que haría.
// - El paso de olas es accesorio: CUALQUIER falla suya (incluido un freno de Instagram al bajar
//   ejemplos) deja la corrida `parcial`, nunca `error` ni frenada, y no cuenta para el
//   cortacircuito de la IA.
// - Siempre se cierra el navegador, se borra el archivo de cookies y se suelta el candado.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import * as dbReal from './db'
import type { CuentaARevisar, EstadoCuenta } from './db'
import { COLUMNAS_METRICAS } from './db'
import { armarFilaVideoRef } from './filas'
import { BloqueoInstagram, ErrorHttpInstagram } from './instagram/bloqueo'
import { medirCuenta } from './medicion'
import { elegirPublicables, type Aprobado } from './mezcla'
import { pasoOlas } from './olas/paso'
import type { GrupoIA, OlaGuardada, ReelVentana } from './olas/tipos'
import type { Analisis, Clasificacion, CuentaPerfil, MedicionCuenta, ReelCrudo } from './tipos'

/** Tope de llamadas a `clasificar` por corrida (presupuesto del plan de Claude de Julian). */
export const MAX_CLASIFICACIONES = 40
/** Términos de búsqueda por corrida (rotan día a día). */
export const MAX_TERMINOS = 6
/** Cuentas nuevas que se toman de cada término. */
export const CUENTAS_POR_TERMINO = 5
/**
 * Tope de cuentas NUEVAS registradas por corrida (búsquedas + explorar). Sin esto entraban
 * ~45–60 por día contra 25 revisadas: la cola crecía sin fin y nunca se vaciaba.
 */
export const MAX_CUENTAS_NUEVAS = 15
/** Cuentas fuertes de Explorar que se miden primero, el mismo día que se descubren. */
export const VIA_RAPIDA_MAX = 5
/** Cuántos resultados se piden a la búsqueda para quedarse con 5 que no conozcamos. */
const RESULTADOS_BUSQUEDA = 15
const REELS_EXPLORAR = 30
const COMENTARIOS_POR_REEL = 20
const FRAMES_POR_REEL = 8
/** Una cuenta descubierta que en estas revisiones no dio ningún destacado deja de revisarse. */
export const REVISIONES_SIN_DESTACADOS = 4

export const MENSAJE_SESION = 'La sesión de Instagram venció: corré `radar login`'
/** Fallas seguidas de la IA que cortan la clasificación y la publicación de la corrida. */
export const UMBRAL_FALLAS_IA = 3
export const MENSAJE_IA = 'Claude no respondió: ¿se agotó el límite del plan o se cerró la sesión de `claude`?'
/** run_id de mentira para la corrida en seco (nunca se escribe). */
const RUN_SECO = '00000000-0000-0000-0000-000000000000'

/**
 * La lista de cuentas a medir hoy: primero las de la vía rápida (a lo sumo VIA_RAPIDA_MAX),
 * después las de la base que no estén repetidas (por usuario), todo cortado en `tope`.
 */
export function listaDelDia(rapidas: CuentaARevisar[], base: CuentaARevisar[], tope: number): CuentaARevisar[] {
  const lista = rapidas.slice(0, VIA_RAPIDA_MAX).slice(0, Math.max(0, tope))
  const vistas = new Set(lista.map((c) => c.usuario))
  for (const c of base) {
    if (lista.length >= tope) break
    if (vistas.has(c.usuario)) continue
    vistas.add(c.usuario)
    lista.push(c)
  }
  return lista
}

// ---------- dependencias (inyectables para las pruebas) ----------

/** Lo que la corrida usa del cliente de Instagram. */
export interface ClienteIG {
  perfil(usuario: string): Promise<CuentaPerfil>
  reelsDeCuenta(perfil: CuentaPerfil, n: number): Promise<ReelCrudo[]>
  buscarCuentas(termino: string, n: number): Promise<string[]>
  explorar(n: number): Promise<ReelCrudo[]>
  comentarios(pk: string, n: number): Promise<string[]>
  cookiesNetscape(destino: string): Promise<void>
  cerrar(): Promise<void>
}

export type DbRadar = Pick<
  typeof dbReal,
  | 'leerConfig'
  | 'crearCorrida'
  | 'cerrarCorrida'
  | 'yaCorrioHoy'
  | 'cuentasParaRevisar'
  | 'cuentasConocidas'
  | 'registrarCuentas'
  | 'actualizarCuenta'
  | 'anotarFalloCuenta'
  | 'marcarCuentaInmobiliaria'
  | 'busquedasDeHoy'
  | 'vistos'
  | 'marcarVisto'
  | 'semanaPublicada'
  | 'ejemplosNoSirve'
  | 'refsExistentes'
  | 'refsConVideo'
  | 'upsertVideoRef'
  | 'guardarClasificado'
  | 'completarFormato'
  | 'leerVentana'
  | 'leerClasificados'
  | 'leerOlas'
  | 'guardarOla'
  | 'terminarOlas'
>

export interface Candado {
  /** true si se tomó; false si otra corrida viva lo tiene. */
  tomar(): boolean
  soltar(): void
}

export interface Deps {
  db: DbRadar
  abrirCliente(): Promise<ClienteIG>
  pausaEntreCuentas(): Promise<void>
  clasificar(reel: ReelCrudo, perfil: CuentaPerfil, comentarios: string[], ejemplosNoSirve: string[]): Promise<Clasificacion>
  analizar(
    insumos: { frames: string[]; transcripcion: string },
    reel: ReelCrudo & { multiplicador: number },
    base: number,
    perfil: CuentaPerfil,
    comentarios: string[],
  ): Promise<Analisis>
  extraerFrames(mp4: string, destino: string, n?: number): Promise<string[]>
  transcribir(mp4: string, destino: string): Promise<string>
  bajarYSubir(shortcode: string, cookiesPath: string): Promise<{ videoPath: string; portadaPath: string | null; mp4Local: string }>
  limpiarRetencion(): Promise<number>
  agrupar(reels: ReelVentana[], activas: OlaGuardada[], ocultas: OlaGuardada[], minCuentas: number): Promise<GrupoIA[]>
  candado: Candado
  /** Carpeta de temporales del radar (~/.radar-referencias/tmp). */
  rutaTmp: string
  ahora(): Date
  log(msg: string): void
  borrar(ruta: string): void
}

export interface OpcionesCorrida {
  seco: boolean
  forzar: boolean
  /** git short sha de la versión que corre ('?' si no se pudo leer). */
  version?: string
  /** Topes chicos para probar en vivo sin gastar la cuenta ni el plan (RADAR_TOPE_CUENTAS_PRUEBA). */
  prueba?: { cuentas: number; clasificaciones: number; terminos: number }
}

export type EstadoCorrida = 'ok' | 'parcial' | 'frenada_por_instagram' | 'error' | 'ya_corrio_hoy' | 'ocupado'

// ---------- helpers puros ----------

const sinArroba = (u: string) => u.replace(/^@/, '').trim().toLowerCase()
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e))
const esInmobiliario = (c: Clasificacion) => c.categoria === 'inmobiliario_ar' || c.categoria === 'inmobiliario_otro_pais'

/**
 * Cómo queda la cuenta después de esta revisión. Una DESCUBIERTA (búsqueda/explorar) que
 * en 4 revisiones no dio ni un destacado se desactiva; las semillas nunca se apagan solas.
 */
export function estadoTrasRevision(c: CuentaARevisar, med: Pick<MedicionCuenta, 'candidatos'>): EstadoCuenta {
  const vecesRevisada = c.vecesRevisada + 1
  const destacados = c.destacados + med.candidatos.length
  const descubierta = c.origen === 'busqueda' || c.origen === 'explorar'
  const activa = !(descubierta && vecesRevisada >= REVISIONES_SIN_DESTACADOS && destacados === 0)
  return { vecesRevisada, destacados, activa }
}

/** Fila con SOLO las métricas (mismo formato que la fila completa) para refrescar una referencia existente. */
export function filaMetricas(
  reel: ReelCrudo & { multiplicador: number },
  base: number,
  baseN: number,
  perfil: CuentaPerfil,
): Record<string, unknown> {
  const clasVacia: Clasificacion = { categoria: 'formato_otro_rubro', tema: 'otro', puntaje: 0, razon: '', temaDetalle: '' }
  const anVacio: Analisis = { tema: '', gancho: '', formato: '', por_que: '', comentarios_analisis: '', adaptacion_diego: '', transcripcion: '' }
  const completa = armarFilaVideoRef(reel, base, baseN, perfil, clasVacia, anVacio, { videoPath: null, portadaPath: null }, RUN_SECO)
  const out: Record<string, unknown> = { ig_shortcode: completa.ig_shortcode }
  for (const c of COLUMNAS_METRICAS) out[c] = completa[c]
  return out
}

/** Candado con pid: si el archivo existe pero ese proceso ya no vive, se toma igual. */
export function candadoArchivo(ruta: string): Candado {
  const vive = (pid: number) => {
    try {
      process.kill(pid, 0)
      return true
    } catch (e) {
      return (e as NodeJS.ErrnoException).code === 'EPERM'
    }
  }
  return {
    tomar() {
      mkdirSync(dirname(ruta), { recursive: true })
      try {
        writeFileSync(ruta, String(process.pid), { flag: 'wx' })
        return true
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
        const pid = Number(readFileSync(ruta, 'utf8').trim())
        if (Number.isInteger(pid) && pid > 0 && pid !== process.pid && vive(pid)) return false
        writeFileSync(ruta, String(process.pid)) // candado viejo de una corrida muerta
        return true
      }
    },
    soltar() {
      try {
        if (existsSync(ruta) && readFileSync(ruta, 'utf8').trim() === String(process.pid)) rmSync(ruta, { force: true })
      } catch {
        // soltar nunca tira: está en el finally
      }
    },
  }
}

// ---------- la corrida ----------

type Candidato = {
  reel: ReelCrudo & { multiplicador: number }
  base: number
  baseN: number
  perfil: CuentaPerfil
  cuenta: CuentaARevisar
}

type AprobadoCompleto = Candidato & { clas: Clasificacion; comentarios: string[] }

export async function correr(
  opts: OpcionesCorrida,
  deps: Deps = depsReales(),
): Promise<{ estado: EstadoCorrida; publicadas: number }> {
  const { db, log } = deps
  const seco = opts.seco
  if (!deps.candado.tomar()) {
    log('Hay otra corrida del radar en curso: salgo sin hacer nada.')
    return { estado: 'ocupado', publicadas: 0 }
  }

  const cont: dbReal.Contadores = { cuentas_revisadas: 0, reels_mirados: 0, candidatos: 0, publicadas: 0 }
  const errores: string[] = []
  /** Paso del primer error de reel/cuenta: es el que queda anotado en una corrida parcial. */
  let pasoError: string | null = null
  const anotar = (texto: string) => {
    errores.push(texto)
    pasoError ??= paso
  }
  let paso = 'inicio'
  let runId = RUN_SECO
  let corridaAbierta = false
  let cliente: ClienteIG | null = null
  let cookies: string | null = null

  try {
    if (!opts.forzar && (await db.yaCorrioHoy())) {
      log('El radar ya corrió hoy: salgo (usá --forzar para correr igual).')
      return { estado: 'ya_corrio_hoy', publicadas: 0 }
    }
    if (!seco) {
      runId = await db.crearCorrida(opts.version ?? '?')
      corridaAbierta = true
    }
    /** Archivo de cookies de Instagram para yt-dlp: se crea la primera vez y lo reusan publicar y olas. */
    const obtenerCookies = async (): Promise<string> => {
      if (cookies) return cookies
      if (!cliente) throw new Error('no hay sesión de Instagram para sacar las cookies')
      mkdirSync(deps.rutaTmp, { recursive: true, mode: 0o700 })
      const ruta = join(deps.rutaTmp, `cookies-${process.pid}.txt`)
      cookies = ruta // se anota antes de escribir: si falla a medias, el finally igual lo borra
      try {
        await cliente.cookiesNetscape(ruta)
      } catch (e) {
        // Que la próxima llamada lo reintente en vez de devolver un archivo a medias.
        deps.borrar(ruta)
        cookies = null
        throw e
      }
      return ruta
    }
    paso = 'config'
    const cfg = await db.leerConfig()
    const topeCuentas = Math.min(cfg.topeCuentas, opts.prueba?.cuentas ?? Infinity)
    const topeClasif = Math.min(MAX_CLASIFICACIONES, opts.prueba?.clasificaciones ?? Infinity)
    const topeTerminos = Math.min(MAX_TERMINOS, opts.prueba?.terminos ?? Infinity)
    if (seco) log('— CORRIDA EN SECO: no se escribe nada en Supabase ni se sube nada —')

    paso = 'sesion'
    cliente = await deps.abrirCliente()

    // ---- descubrir ----
    paso = 'descubrir'
    const nuevas: Array<{ usuario: string; origen: 'busqueda' | 'explorar' }> = []
    const sumarNuevas = async (usuarios: string[], origen: 'busqueda' | 'explorar', max: number) => {
      const limpios = [...new Set(usuarios.map(sinArroba).filter(Boolean))]
      const conocidas = await db.cuentasConocidas(limpios)
      const cupo = Math.max(0, MAX_CUENTAS_NUEVAS - nuevas.length)
      const libres = limpios.filter((u) => !conocidas.has(u) && !nuevas.some((n) => n.usuario === u)).slice(0, Math.min(max, cupo))
      nuevas.push(...libres.map((usuario) => ({ usuario, origen })))
      return libres
    }
    // Vía rápida: Explorar corre PRIMERO (si no, las búsquedas llenan el cupo de cuentas nuevas y
    // la vía rápida nunca entra). Aporta como mucho VIA_RAPIDA_MAX cuentas, de mayor a menor
    // vistas; las búsquedas llenan después el resto del cupo.
    let rapidas: CuentaARevisar[] = []
    try {
      const reels = await cliente.explorar(REELS_EXPLORAR)
      // De explorar solo interesan autores cuyo reel ya juega en la liga de los candidatos.
      // Ordenadas por vistas: así el cupo favorece a las más fuertes (y una cuenta con varios
      // reels queda rankeada por el mejor).
      const fuertes = reels.filter((r) => (r.vistas ?? 0) >= cfg.vistasMin).sort((a, b) => (b.vistas ?? 0) - (a.vistas ?? 0))
      const libres = await sumarNuevas(fuertes.map((r) => r.cuenta), 'explorar', VIA_RAPIDA_MAX)
      log(`explorar: ${reels.length} reels (${fuertes.length} con ≥ ${cfg.vistasMin} vistas), ${libres.length} cuentas nuevas`)
      rapidas = libres.map((usuario) => ({
        usuario,
        origen: 'explorar' as const,
        rubro: 'otro' as const,
        vecesRevisada: 0,
        destacados: 0,
        ultimaRevisionAt: null,
        creadaAt: null,
      }))
      if (rapidas.length) log(`vía rápida: ${rapidas.length} cuentas de Explorar se miden hoy (${rapidas.map((c) => c.usuario).join(', ')})`)
    } catch (e) {
      if (e instanceof BloqueoInstagram) throw e
      anotar(`explorar: ${msg(e)}`)
      log(`explorar falló: ${msg(e)}`)
    }
    const terminos = await db.busquedasDeHoy(topeTerminos, !seco)
    for (const termino of terminos) {
      if (nuevas.length >= MAX_CUENTAS_NUEVAS) break
      // Pausa antes de cada búsqueda: la primera va después de Explorar.
      await deps.pausaEntreCuentas()
      try {
        const libres = await sumarNuevas(await cliente.buscarCuentas(termino, RESULTADOS_BUSQUEDA), 'busqueda', CUENTAS_POR_TERMINO)
        log(`búsqueda "${termino}": ${libres.length} cuentas nuevas${libres.length ? ` (${libres.join(', ')})` : ''}`)
      } catch (e) {
        if (e instanceof BloqueoInstagram) throw e
        anotar(`búsqueda "${termino}": ${msg(e)}`)
        log(`búsqueda "${termino}" falló: ${msg(e)}`)
      }
    }
    if (!seco) {
      for (const origen of ['busqueda', 'explorar'] as const) {
        const us = nuevas.filter((n) => n.origen === origen).map((n) => n.usuario)
        if (us.length) await db.registrarCuentas(us, origen)
      }
    }

    // ---- medir ----
    paso = 'medir'
    let cuentas = listaDelDia(rapidas, await db.cuentasParaRevisar(Math.max(0, topeCuentas - rapidas.length)), topeCuentas)
    if (seco) {
      // En seco las descubiertas no se registraron: se suman a mano, detrás de las de la base.
      const enLista = new Set(cuentas.map((c) => c.usuario))
      const extra: CuentaARevisar[] = nuevas
        .filter((n) => !enLista.has(n.usuario))
        .map((n) => ({ usuario: n.usuario, origen: n.origen, rubro: 'otro', vecesRevisada: 0, destacados: 0, ultimaRevisionAt: null, creadaAt: null }))
      cuentas = [...cuentas, ...extra].slice(0, topeCuentas)
    }
    const candidatos: Candidato[] = []
    // Fallas 401/403 seguidas entre cuentas: una sola es un perfil restringido, pero varias
    // seguidas son la sesión del servidor vencida (Instagram contesta 401/403 sin redirigir).
    // Las de la racha quedan pendientes: si la racha se corta (o la corrida termina) con menos de
    // 3, eran culpa de la cuenta y se les anota la falla; si llega a 3, no.
    let pendientes401: CuentaARevisar[] = []
    const anotarFallo = async (c: CuentaARevisar) => {
      const estado = estadoTrasRevision(c, { candidatos: [] })
      log(`@${c.usuario} falló${estado.activa ? '' : ' → se desactiva'}`)
      if (seco) return
      try {
        await db.anotarFalloCuenta(c.usuario, estado)
      } catch (e2) {
        log(`@${c.usuario}: no se pudo anotar la falla (${msg(e2)})`)
      }
    }
    const soltarPendientes = async () => {
      const lista = pendientes401
      pendientes401 = []
      for (const p of lista) await anotarFallo(p)
    }
    for (const [i, c] of cuentas.entries()) {
      if (cont.reels_mirados >= cfg.topeReels) {
        log(`tope de ${cfg.topeReels} reels alcanzado: no se miran más cuentas`)
        break
      }
      if (i > 0) await deps.pausaEntreCuentas()
      try {
        const perfil = await cliente.perfil(c.usuario)
        const reels = await cliente.reelsDeCuenta(perfil, cfg.reelsBase)
        await soltarPendientes()
        cont.cuentas_revisadas++
        cont.reels_mirados += reels.length
        const med = medirCuenta(reels, cfg, deps.ahora())
        const estado = estadoTrasRevision(c, med)
        if (!seco) await db.actualizarCuenta(c.usuario, perfil, med, estado)
        log(
          `@${c.usuario}: ${reels.length} reels, base ${med.base == null ? 'insuficiente' : `${Math.round(med.base)} (n=${med.baseN})`}, ${med.candidatos.length} candidatos${estado.activa ? '' : ' → se desactiva'}`,
        )
        if (med.base != null) {
          for (const reel of med.candidatos) candidatos.push({ reel, base: med.base, baseN: med.baseN, perfil, cuenta: c })
        }
      } catch (e) {
        if (e instanceof BloqueoInstagram) throw e
        if (e instanceof ErrorHttpInstagram && (e.status === 401 || e.status === 403)) {
          pendientes401.push(c)
          if (pendientes401.length >= 3) {
            throw new BloqueoInstagram('login', `${pendientes401.length} cuentas seguidas con HTTP ${e.status}: la sesión del servidor venció`)
          }
          anotar(`@${c.usuario}: ${msg(e)}`)
          log(`@${c.usuario} falló con HTTP ${e.status} (${pendientes401.length} seguidas): ${msg(e)}`)
          continue
        }
        await soltarPendientes()
        anotar(`@${c.usuario}: ${msg(e)}`)
        // La falla cuenta como revisión (sin destacados): corre ultima_revision_at para que la
        // cuenta no quede primera en la cola para siempre, y una descubierta que falla 4 veces
        // se apaga sola. Las semillas nunca (estadoTrasRevision).
        const estado = estadoTrasRevision(c, { candidatos: [] })
        log(`@${c.usuario} falló: ${msg(e)}${estado.activa ? '' : ' → se desactiva'}`)
        if (!seco) {
          try {
            await db.anotarFalloCuenta(c.usuario, estado)
          } catch (e2) {
            log(`@${c.usuario}: no se pudo anotar la falla (${msg(e2)})`)
          }
        }
      }
    }
    await soltarPendientes()
    cont.candidatos = candidatos.length

    // ---- clasificar ----
    paso = 'clasificar'
    const codigos = candidatos.map((c) => c.reel.shortcode)
    const existentes = codigos.length ? await db.refsExistentes(codigos) : new Set<string>()
    for (const c of candidatos.filter((x) => existentes.has(x.reel.shortcode))) {
      // Ya publicada: solo se refrescan las métricas, sin gastar IA.
      if (!seco) await db.upsertVideoRef(filaMetricas(c.reel, c.base, c.baseN, c.perfil))
      log(`${c.reel.shortcode} ya está en Referencias: métricas al día (${c.reel.vistas} vistas)`)
    }
    const resto = candidatos.filter((x) => !existentes.has(x.reel.shortcode))
    const yaVistos = resto.length ? await db.vistos(resto.map((c) => c.reel.shortcode)) : new Set<string>()
    const pendientes = resto
      .filter((c) => !yaVistos.has(c.reel.shortcode))
      .sort((a, b) => b.reel.multiplicador - a.reel.multiplicador)
    const ejemplos = pendientes.length ? await db.ejemplosNoSirve(20) : []
    const aprobados: AprobadoCompleto[] = []
    const marcar = async (c: Candidato, resultado: dbReal.ResultadoVisto, motivo: string | null) => {
      if (seco) return
      try {
        await db.marcarVisto({ shortcode: c.reel.shortcode, cuenta: c.perfil.usuario, multiplicador: c.reel.multiplicador, resultado, motivo, runId })
      } catch (e) {
        anotar(`${c.reel.shortcode}: no se pudo marcar visto (${msg(e)})`)
      }
    }
    // Cortacircuito de la IA (ver arriba): cuenta llamadas, fallas y fallas seguidas.
    const ia = { llamadas: 0, fallas: 0, seguidas: 0, cortada: false }
    const iaOk = () => {
      ia.llamadas++
      ia.seguidas = 0
    }
    const iaFallo = () => {
      ia.llamadas++
      ia.fallas++
      ia.seguidas++
      if (ia.seguidas >= UMBRAL_FALLAS_IA && !ia.cortada) {
        ia.cortada = true
        anotar(`IA: ${UMBRAL_FALLAS_IA} fallas seguidas, se cortó la clasificación y la publicación`)
        log(`la IA falló ${UMBRAL_FALLAS_IA} veces seguidas: no se clasifica ni se publica más en esta corrida`)
      }
    }
    let usadas = 0
    for (const c of pendientes) {
      if (ia.cortada) break // lo que queda no se marca: lo mira la próxima corrida
      if (usadas >= topeClasif) {
        log(`tope de ${topeClasif} clasificaciones: ${pendientes.length - usadas} candidatos quedan para la próxima corrida`)
        break
      }
      usadas++
      let comentarios: string[] = []
      if ((c.reel.comentarios ?? 0) > 0) {
        try {
          comentarios = await cliente.comentarios(c.reel.pk, COMENTARIOS_POR_REEL)
        } catch (e) {
          if (e instanceof BloqueoInstagram) throw e
          log(`${c.reel.shortcode}: sin comentarios (${msg(e)})`) // se clasifica igual
        }
      }
      let clas: Clasificacion
      try {
        clas = await deps.clasificar(c.reel, c.perfil, comentarios, ejemplos)
        iaOk()
      } catch (e) {
        if (e instanceof BloqueoInstagram) throw e
        iaFallo()
        anotar(`${c.reel.shortcode}: clasificación (${msg(e)})`)
        log(`${c.reel.shortcode}: la clasificación falló: ${msg(e)}`)
        await marcar(c, 'error', `clasificación: ${msg(e)}`)
        continue
      }
      if (!seco) {
        // Accesorio: alimenta la detección de olas. Si falla, se loguea y el reel sigue (no vuelve parcial la corrida).
        try {
          await db.guardarClasificado({
            shortcode: c.reel.shortcode,
            cuenta: c.perfil.usuario,
            clas,
            multiplicador: c.reel.multiplicador,
            vistas: c.reel.vistas,
            publicadoAt: c.reel.publicadoAt,
            comentarios,
          })
        } catch (e) {
          log(`${c.reel.shortcode}: no se pudo guardar la clasificación (${msg(e)})`)
        }
      }
      if (esInmobiliario(clas) && c.cuenta.rubro !== 'inmobiliario' && !seco) {
        // Accesorio: si falla, se anota en el log y el reel sigue su camino.
        try {
          await db.marcarCuentaInmobiliaria(c.cuenta.usuario)
          c.cuenta.rubro = 'inmobiliario'
        } catch (e) {
          log(`@${c.cuenta.usuario}: no se pudo marcar como inmobiliaria (${msg(e)})`)
        }
      }
      log(`${c.reel.shortcode} (@${c.perfil.usuario}, ×${c.reel.multiplicador.toFixed(1)}): ${clas.categoria} / ${clas.tema} / ${clas.puntaje} — ${clas.razon}`)
      if (clas.categoria === 'no_sirve') await marcar(c, 'descartado_relevancia', clas.razon)
      else if (clas.puntaje < cfg.puntajeMin) await marcar(c, 'bajo_umbral', `puntaje ${clas.puntaje}: ${clas.razon}`)
      else aprobados.push({ ...c, clas, comentarios })
    }

    // ---- mezcla 80/20 ----
    paso = 'mezcla'
    const porCodigo = new Map(aprobados.map((a) => [a.reel.shortcode, a]))
    const semana = await db.semanaPublicada()
    const publicables = elegirPublicables(
      aprobados.map((a): Aprobado => ({ shortcode: a.reel.shortcode, multiplicador: a.reel.multiplicador, clas: a.clas })),
      semana,
      cfg,
    )
      .map((p) => porCodigo.get(p.shortcode))
      .filter((a): a is AprobadoCompleto => !!a)
    log(`aprobados: ${aprobados.length}; semana: ${semana.inmobiliarias} inmobiliarias / ${semana.otras} otras; se publicarían: ${publicables.length}`)

    // ---- publicar ----
    paso = 'publicar'
    if (seco) {
      for (const a of publicables) {
        log(
          `  PUBLICARÍA ${a.reel.shortcode} @${a.perfil.usuario} ×${a.reel.multiplicador.toFixed(1)} ${a.reel.vistas} vistas — ${a.clas.categoria}/${a.clas.tema}/${a.clas.puntaje}: ${a.clas.razon}`,
        )
      }
    } else {
      for (const a of publicables) {
        if (ia.cortada) {
          log('la IA está cortada: los reels aprobados que faltan se publican en la próxima corrida')
          break
        }
        const codigo = a.reel.shortcode
        const dirFrames = join(deps.rutaTmp, `frames-${codigo}`)
        let mp4Local: string | null = null
        try {
          const medios = await deps.bajarYSubir(codigo, await obtenerCookies())
          mp4Local = medios.mp4Local
          const frames = await deps.extraerFrames(medios.mp4Local, dirFrames, FRAMES_POR_REEL)
          const transcripcion = await deps.transcribir(medios.mp4Local, dirFrames)
          let an: Analisis
          try {
            an = await deps.analizar({ frames, transcripcion }, a.reel, a.base, a.perfil, a.comentarios)
          } catch (e) {
            iaFallo()
            throw e
          }
          iaOk()
          const fila = armarFilaVideoRef(a.reel, a.base, a.baseN, a.perfil, a.clas, an, medios, runId)
          await db.upsertVideoRef(fila)
          try {
            await db.completarFormato(codigo, an.formato)
          } catch (e) {
            log(`${codigo}: no se pudo guardar el formato (${msg(e)})`)
          }
          await marcar(a, 'publicado', null)
          cont.publicadas++
          log(`publicada ${codigo} (@${a.perfil.usuario})`)
        } catch (e) {
          if (e instanceof BloqueoInstagram) throw e
          anotar(`${codigo}: ${msg(e)}`)
          log(`${codigo} no se pudo publicar: ${msg(e)}`)
          await marcar(a, 'error', msg(e))
        } finally {
          // Cuadros y video local se borran pase lo que pase: el análisis ya los usó o falló.
          deps.borrar(dirFrames)
          if (mp4Local) deps.borrar(dirname(mp4Local))
        }
      }
    }

    // ---- olas ----
    paso = 'olas'
    if (ia.cortada) {
      log('la IA está cortada: las olas se buscan en la próxima corrida')
    } else {
      // Accesorio: atrapa TODO (también un freno de Instagram) y la corrida queda parcial.
      try {
        const r = await pasoOlas({
          db,
          agrupar: deps.agrupar,
          bajarYSubir: deps.bajarYSubir,
          borrar: deps.borrar,
          obtenerCookies,
          cfg,
          runId,
          seco,
          ahora: deps.ahora(),
          log,
        })
        if (!seco) log(`olas: ${r.guardadas} guardadas, ${r.terminadas} terminadas`)
      } catch (e) {
        anotar(`olas: ${msg(e)}`)
        log(`el paso de olas falló: ${msg(e)}`)
      }
    }

    // ---- retención ----
    paso = 'limpiar'
    if (!seco) {
      try {
        const n = await deps.limpiarRetencion()
        if (n) log(`retención: ${n} videos borrados del Storage`)
      } catch (e) {
        anotar(`retención: ${msg(e)}`)
      }
    }

    // Hubo con qué trabajar y la IA no respondió NUNCA: no es "parcial", es un error que
    // alguien tiene que mirar (cupo del plan agotado, sesión de `claude` cerrada).
    const iaMuerta = cont.candidatos > 0 && ia.llamadas > 0 && ia.fallas === ia.llamadas
    const estado = iaMuerta ? 'error' : errores.length ? 'parcial' : 'ok'
    const detalle = errores.length ? errores.slice(0, 10).join(' · ') : null
    const mensaje = iaMuerta ? `${MENSAJE_IA}${detalle ? ` — ${detalle}` : ''}` : detalle
    if (corridaAbierta) await db.cerrarCorrida(runId, estado, iaMuerta ? 'ia' : pasoError, cont, mensaje)
    log(`corrida ${estado}: ${cont.cuentas_revisadas} cuentas, ${cont.reels_mirados} reels, ${cont.candidatos} candidatos, ${cont.publicadas} publicadas${mensaje ? ` — ${mensaje}` : ''}`)
    return { estado, publicadas: cont.publicadas }
  } catch (e) {
    let estado: 'frenada_por_instagram' | 'error' = 'error'
    let mensaje = msg(e)
    if (e instanceof BloqueoInstagram) {
      if (e.tipo === 'login') {
        paso = 'sesion'
        mensaje = MENSAJE_SESION
      } else {
        estado = 'frenada_por_instagram'
      }
    }
    log(`corrida ${estado} en el paso "${paso}": ${mensaje}`)
    if (corridaAbierta) {
      try {
        await db.cerrarCorrida(runId, estado, paso, cont, mensaje)
      } catch (e2) {
        log(`no se pudo cerrar la corrida: ${msg(e2)}`)
      }
    }
    return { estado, publicadas: cont.publicadas }
  } finally {
    if (cliente) {
      try {
        await cliente.cerrar()
      } catch (e) {
        log(`no se pudo cerrar el navegador: ${msg(e)}`)
      }
    }
    if (cookies) deps.borrar(cookies)
    deps.candado.soltar()
  }
}

// ---------- dependencias reales ----------

export function depsReales(): Deps {
  // Imports perezosos: las pruebas inyectan dobles y no cargan Playwright ni la CLI de Claude.
  const base = join(homedir(), '.radar-referencias')
  return {
    db: dbReal,
    abrirCliente: async () => {
      const { InstagramCliente } = await import('./instagram/cliente')
      return InstagramCliente.abrir({ headless: true })
    },
    pausaEntreCuentas: async () => {
      const { InstagramCliente } = await import('./instagram/cliente')
      return InstagramCliente.pausaEntreCuentas()
    },
    clasificar: async (...a) => (await import('./ia/clasificar')).clasificar(...a),
    analizar: async (...a) => (await import('./ia/analizar')).analizar(...a),
    extraerFrames: async (mp4, destino, n) => (await import('./ia/insumos-video')).extraerFrames(mp4, destino, n),
    transcribir: async (mp4, destino) => (await import('./ia/insumos-video')).transcribir(mp4, destino),
    bajarYSubir: async (codigo, cookies) => (await import('./medios')).bajarYSubir(codigo, cookies),
    limpiarRetencion: async () => (await import('./medios')).limpiarRetencion(),
    agrupar: async (...a) => (await import('./ia/agrupar')).agrupar(...a),
    candado: candadoArchivo(join(base, 'radar.lock')),
    rutaTmp: join(base, 'tmp'),
    ahora: () => new Date(),
    log: (m) => console.log(`[radar] ${m}`),
    borrar: (ruta) => rmSync(ruta, { recursive: true, force: true }),
  }
}
