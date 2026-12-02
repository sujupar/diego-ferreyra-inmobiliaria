// Cliente de Supabase del radar (service role) y todas las lecturas/escrituras de la corrida.
// Lee el entorno del proceso: el radar real carga ~/.radar-referencias/.env; en desarrollo,
// `--env-file=.env.local`.
//
// Cada función recibe el cliente como último parámetro (por defecto el real) para poder
// probarla con un doble.

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Clasificacion, ConfigRadar, CuentaPerfil, MedicionCuenta } from './tipos'
import type { EstadoOla, OlaGuardada, ReelVentana } from './olas/tipos'
import type { OlaDecidida } from './olas/verificar'

let cliente: SupabaseClient | null = null

export function supabaseAdmin(): SupabaseClient {
  if (cliente) return cliente
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en el entorno del radar')
  }
  cliente = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return cliente
}

const sb0 = () => supabaseAdmin()
/** Las listas `in (...)` van por lotes: una URL con 300 shortcodes se pasa de largo. */
const LOTE = 100

function lotes<T>(xs: T[]): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += LOTE) out.push(xs.slice(i, i + LOTE))
  return out
}

function falla(que: string, error: { message: string } | null): void {
  if (error) throw new Error(`${que}: ${error.message}`)
}

const sinArroba = (u: string) => u.replace(/^@/, '').trim().toLowerCase()

// ---------- helpers puros (probados en db.test.ts) ----------

const fmtDiaBA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** Día calendario en Buenos Aires (AAAA-MM-DD). "Hoy" del radar es siempre el de acá. */
export function diaBA(d: Date): string {
  return fmtDiaBA.format(d)
}

const CLAVES_CONFIG: Record<keyof ConfigRadar, string> = {
  multiplicadorMin: 'multiplicador_min',
  diasMax: 'dias_max',
  vistasMin: 'vistas_min',
  reelsBase: 'reels_base',
  diasMaduro: 'dias_maduro',
  puntajeMin: 'puntaje_min',
  topeDiario: 'tope_diario',
  topeCuentas: 'tope_cuentas',
  topeReels: 'tope_reels',
  olasDias: 'olas_dias',
  olasMinCuentas: 'olas_min_cuentas',
}

/** Arma la config desde las filas de `radar_config`. Falta una clave o no es número → error (nunca un default mudo). */
export function configDesdeFilas(filas: Array<{ clave: string; valor: unknown }>): ConfigRadar {
  const mapa = new Map(filas.map((f) => [f.clave, f.valor]))
  const cfg = {} as ConfigRadar
  for (const [campo, clave] of Object.entries(CLAVES_CONFIG) as Array<[keyof ConfigRadar, string]>) {
    const v = Number(mapa.get(clave))
    if (!mapa.has(clave) || !Number.isFinite(v)) throw new Error(`radar_config: falta o no es número la clave "${clave}"`)
    cfg[campo] = v
  }
  return cfg
}

export type OrigenCuenta = 'semilla' | 'busqueda' | 'explorar'

export interface CuentaARevisar {
  usuario: string
  origen: OrigenCuenta | null
  rubro: 'inmobiliario' | 'otro' | null
  vecesRevisada: number
  destacados: number
  ultimaRevisionAt: string | null
  /** Alta en radar_cuentas: desempata las nunca revisadas por orden de llegada (FIFO). */
  creadaAt: string | null
}

/**
 * Semillas primero, después las inmobiliarias, y dentro de cada grupo la revisada hace más
 * tiempo (nunca = primera). Empate (p. ej. dos nunca revisadas): la que llegó antes. NUNCA por
 * nombre: eso dejaba sin turno para siempre a las cuentas del final del alfabeto.
 * Es el mismo orden de grupos que arma `cuentasParaRevisar` (acá, para las pruebas y el seco);
 * el techo de semillas de esa consulta no se aplica acá.
 */
export function ordenarCuentas(cuentas: CuentaARevisar[]): CuentaARevisar[] {
  const grupo = (c: CuentaARevisar) => (c.origen === 'semilla' ? 0 : c.rubro === 'inmobiliario' ? 1 : 2)
  const t = (x: string | null) => (x ? new Date(x).getTime() : -Infinity)
  return [...cuentas].sort(
    (a, b) => grupo(a) - grupo(b) || t(a.ultimaRevisionAt) - t(b.ultimaRevisionAt) || t(a.creadaAt) - t(b.creadaAt),
  )
}

/** Rotación de búsquedas: `n` términos desde el cursor, dando la vuelta. Devuelve el cursor siguiente. */
export function rotarBusquedas(terminos: string[], cursor: number, n: number): { elegidos: string[]; siguiente: number } {
  if (terminos.length === 0) return { elegidos: [], siguiente: 0 }
  const inicio = ((Math.trunc(cursor) % terminos.length) + terminos.length) % terminos.length
  const k = Math.min(n, terminos.length)
  const elegidos = Array.from({ length: k }, (_, i) => terminos[(inicio + i) % terminos.length])
  return { elegidos, siguiente: (inicio + k) % terminos.length }
}

/** Lo único que se refresca de una referencia que ya existe: jamás el estado, el guion ni el análisis. */
export const COLUMNAS_METRICAS = ['vistas', 'likes', 'comentarios', 'multiplicador', 'baseline_cuenta', 'seguidores'] as const

export function soloMetricas(fila: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const c of COLUMNAS_METRICAS) if (c in fila) out[c] = fila[c]
  out.updated_at = new Date().toISOString()
  return out
}

// ---------- config y corridas ----------

export async function leerConfig(sb: SupabaseClient = sb0()): Promise<ConfigRadar> {
  const { data, error } = await sb.from('radar_config').select('clave, valor')
  falla('no se pudo leer radar_config', error)
  return configDesdeFilas((data ?? []) as Array<{ clave: string; valor: unknown }>)
}

export async function crearCorrida(version: string, sb: SupabaseClient = sb0()): Promise<string> {
  const { data, error } = await sb.from('radar_corridas').insert({ estado: 'corriendo', version }).select('id').single()
  falla('no se pudo crear la corrida', error)
  return (data as { id: string }).id
}

export interface Contadores {
  cuentas_revisadas: number
  reels_mirados: number
  candidatos: number
  publicadas: number
}

export async function cerrarCorrida(
  id: string,
  estado: 'ok' | 'parcial' | 'frenada_por_instagram' | 'error',
  paso: string | null,
  contadores: Contadores,
  mensaje: string | null,
  sb: SupabaseClient = sb0(),
): Promise<void> {
  const { error } = await sb
    .from('radar_corridas')
    .update({ estado, paso, ...contadores, mensaje: mensaje?.slice(0, 2000) ?? null, fin: new Date().toISOString() })
    .eq('id', id)
  falla('no se pudo cerrar la corrida', error)
}

/** ¿Ya hubo hoy (día de Buenos Aires) una corrida que terminó bien o a medias? */
/** Errores en el día a partir de los cuales se deja de reintentar hasta mañana. */
export const MAX_ERRORES_POR_DIA = 3

/**
 * ¿Ya no hay que correr más hoy? launchd lo dispara cada hora de 8 a 20 para reintentar
 * si la Mac dormía o falló la red; esto decide si ese disparo trabaja o sale.
 * Cierra el día: una corrida ok/parcial, una frenada por Instagram (insistir cada hora
 * sería peor) o 3 errores (no mandar un aviso por hora por la misma falla).
 */
export function terminadoHoy(estadosDeHoy: string[]): boolean {
  if (estadosDeHoy.some((e) => e === 'ok' || e === 'parcial' || e === 'frenada_por_instagram')) return true
  return estadosDeHoy.filter((e) => e === 'error').length >= MAX_ERRORES_POR_DIA
}

/** Medianoche de Buenos Aires (UTC−3, sin horario de verano) del día de `ahora`, en ISO UTC. */
export function inicioDiaBA(ahora: Date): string {
  return new Date(`${diaBA(ahora)}T00:00:00-03:00`).toISOString()
}

export async function yaCorrioHoy(ahora: Date = new Date(), sb: SupabaseClient = sb0()): Promise<boolean> {
  const { data, error } = await sb.from('radar_corridas').select('estado, inicio').gte('inicio', inicioDiaBA(ahora))
  falla('no se pudo leer radar_corridas', error)
  const deHoy = ((data ?? []) as Array<{ estado: string; inicio: string }>).filter((c) => diaBA(new Date(c.inicio)) === diaBA(ahora))
  return terminadoHoy(deHoy.map((c) => c.estado))
}

// ---------- cuentas ----------

/** Fracción máxima del tope que se llevan las semillas: el resto es para las descubiertas. */
export const FRACCION_SEMILLAS = 0.6

/**
 * Activas y con menos de 3 descartes a mano, en el orden de revisión, hasta `tope`.
 * El orden y el límite van EN LA CONSULTA (no en JS): PostgREST corta en 1000 filas, y
 * ordenar en memoria sobre un subconjunto arbitrario dejaba afuera semillas e inmobiliarias.
 *
 * Consultas ordenadas por grupo: semillas (hasta ceil(60 % del tope)) → inmobiliarias
 * descubiertas → otras. Sin ese techo, con 30+ semillas y un tope de 25 las cuentas que
 * descubre el radar no se revisarían nunca. Si los grupos de después no llenan el tope,
 * el sobrante vuelve a las semillas (cuarta consulta): un cupo vacío no sirve a nadie.
 */
export async function cuentasParaRevisar(tope: number, sb: SupabaseClient = sb0()): Promise<CuentaARevisar[]> {
  const NO_SEMILLA = 'origen.is.null,origen.neq.semilla'
  const SEMILLAS = (q: any) => q.eq('origen', 'semilla') // eslint-disable-line @typescript-eslint/no-explicit-any
  const topeSemillas = Math.ceil(tope * FRACCION_SEMILLAS)
  const out: CuentaARevisar[] = []

  const leer = async (filtrar: (q: any) => any, limite: number) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (limite <= 0) return
    const base = sb
      .from('radar_cuentas')
      .select('usuario, origen, rubro, veces_revisada, destacados, ultima_revision_at, created_at')
      .eq('activa', true)
      .lt('descartes_manuales', 3)
    const { data, error } = await filtrar(base)
      .order('ultima_revision_at', { ascending: true, nullsFirst: true })
      .order('created_at', { ascending: true })
      .limit(limite)
    falla('no se pudo leer radar_cuentas', error)
    for (const f of (data ?? []) as Array<{
      usuario: string
      origen: OrigenCuenta | null
      rubro: 'inmobiliario' | 'otro' | null
      veces_revisada: number | null
      destacados: number | null
      ultima_revision_at: string | null
      created_at: string | null
    }>) {
      if (out.length >= tope) break
      if (out.some((c) => c.usuario === f.usuario)) continue
      out.push({
        usuario: f.usuario,
        origen: f.origen,
        rubro: f.rubro,
        vecesRevisada: f.veces_revisada ?? 0,
        destacados: f.destacados ?? 0,
        ultimaRevisionAt: f.ultima_revision_at,
        creadaAt: f.created_at,
      })
    }
  }

  await leer(SEMILLAS, Math.min(topeSemillas, tope))
  const semillasLeidas = out.length
  await leer((q) => q.eq('rubro', 'inmobiliario').or(NO_SEMILLA), tope - out.length)
  await leer((q) => q.or('rubro.is.null,rubro.neq.inmobiliario').or(NO_SEMILLA), tope - out.length)
  // Sobrante → más semillas. Solo si el techo las cortó (si vinieron menos, no hay más).
  if (out.length < tope && semillasLeidas >= topeSemillas) {
    await leer(SEMILLAS, semillasLeidas + (tope - out.length))
  }
  return out.slice(0, tope)
}

/** De estos usuarios, cuáles ya están en `radar_cuentas` (activos o no: una desactivada no se re-descubre). */
export async function cuentasConocidas(usuarios: string[], sb: SupabaseClient = sb0()): Promise<Set<string>> {
  const out = new Set<string>()
  for (const lote of lotes([...new Set(usuarios.map(sinArroba))])) {
    const { data, error } = await sb.from('radar_cuentas').select('usuario').in('usuario', lote)
    falla('no se pudo leer radar_cuentas', error)
    for (const f of (data ?? []) as Array<{ usuario: string }>) out.add(f.usuario)
  }
  return out
}

/** Registra cuentas descubiertas. Rubro `otro` hasta que la IA clasifique uno de sus reels como inmobiliario. */
export async function registrarCuentas(usuarios: string[], origen: OrigenCuenta, sb: SupabaseClient = sb0()): Promise<void> {
  const filas = [...new Set(usuarios.map(sinArroba))].filter(Boolean).map((usuario) => ({
    usuario,
    origen,
    rubro: origen === 'semilla' ? 'inmobiliario' : 'otro',
  }))
  if (filas.length === 0) return
  const { error } = await sb.from('radar_cuentas').upsert(filas, { onConflict: 'usuario', ignoreDuplicates: true })
  falla('no se pudieron registrar cuentas', error)
}

export interface EstadoCuenta {
  vecesRevisada: number
  destacados: number
  activa: boolean
}

export async function actualizarCuenta(
  usuario: string,
  perfil: CuentaPerfil,
  medicion: MedicionCuenta,
  estado: EstadoCuenta,
  sb: SupabaseClient = sb0(),
): Promise<void> {
  const ahora = new Date().toISOString()
  const patch: Record<string, unknown> = {
    ig_user_id: perfil.igUserId,
    seguidores: perfil.seguidores,
    veces_revisada: estado.vecesRevisada,
    destacados: estado.destacados,
    ultima_revision_at: ahora,
    activa: estado.activa,
  }
  // Una base insuficiente no pisa la última que sí sirvió.
  if (medicion.base != null) {
    patch.base_vistas = Math.round(medicion.base)
    patch.base_n = medicion.baseN
    patch.base_medida_at = ahora
  }
  const { error } = await sb.from('radar_cuentas').update(patch).eq('usuario', sinArroba(usuario))
  falla(`no se pudo actualizar @${usuario}`, error)
}

/**
 * Una revisión que FALLÓ (perfil privado, forma inesperada, red) igual cuenta como revisión:
 * se corre `ultima_revision_at` y suma `veces_revisada`. Sin esto, la cuenta rota quedaba
 * primera en la cola para siempre. La regla de desactivación (`estado.activa`) la decide
 * `estadoTrasRevision`, que nunca apaga una semilla.
 */
export async function anotarFalloCuenta(usuario: string, estado: EstadoCuenta, sb: SupabaseClient = sb0()): Promise<void> {
  const { error } = await sb
    .from('radar_cuentas')
    .update({ veces_revisada: estado.vecesRevisada, ultima_revision_at: new Date().toISOString(), activa: estado.activa })
    .eq('usuario', sinArroba(usuario))
  falla(`no se pudo anotar la falla de @${usuario}`, error)
}

export async function marcarCuentaInmobiliaria(usuario: string, sb: SupabaseClient = sb0()): Promise<void> {
  const { error } = await sb.from('radar_cuentas').update({ rubro: 'inmobiliario' }).eq('usuario', sinArroba(usuario))
  falla(`no se pudo marcar @${usuario} como inmobiliaria`, error)
}

// ---------- búsquedas ----------

/** Los términos de hoy, rotando. Con `avanzar=false` (corrida en seco) no se mueve el cursor. */
export async function busquedasDeHoy(n: number, avanzar: boolean, sb: SupabaseClient = sb0()): Promise<string[]> {
  const { data, error } = await sb.from('radar_busquedas').select('termino').eq('activo', true).order('termino')
  falla('no se pudo leer radar_busquedas', error)
  const terminos = ((data ?? []) as Array<{ termino: string }>).map((f) => f.termino)
  const { data: c, error: e2 } = await sb.from('radar_config').select('valor').eq('clave', 'busquedas_cursor').maybeSingle()
  falla('no se pudo leer el cursor de búsquedas', e2)
  const cursor = Number((c as { valor?: unknown } | null)?.valor ?? 0) || 0
  const { elegidos, siguiente } = rotarBusquedas(terminos, cursor, n)
  if (avanzar && terminos.length > 0) {
    const { error: e3 } = await sb.from('radar_config').upsert({ clave: 'busquedas_cursor', valor: siguiente }, { onConflict: 'clave' })
    falla('no se pudo guardar el cursor de búsquedas', e3)
  }
  return elegidos
}

// ---------- vistos ----------

/**
 * Un reel que falló (`error`) se reintenta en las corridas siguientes durante este plazo,
 * contado desde el PRIMER error. Una caída pasajera (Claude sin cupo, Supabase, la red) no
 * pierde el reel para siempre; uno roto de verdad se abandona tras ~7 reintentos diarios.
 */
export const DIAS_REINTENTO_ERROR = 7

/** ¿Esta fila de radar_vistos cuenta como "ya visto"? Puro: se prueba sin base. */
export function cuentaComoVisto(f: { resultado: string | null; visto_at: string | null }, ahora: Date): boolean {
  if (f.resultado !== 'error') return true
  const t = f.visto_at ? Date.parse(f.visto_at) : NaN
  if (!Number.isFinite(t)) return false
  return ahora.getTime() - t > DIAS_REINTENTO_ERROR * 86_400_000
}

export async function vistos(shortcodes: string[], sb: SupabaseClient = sb0(), ahora: Date = new Date()): Promise<Set<string>> {
  const out = new Set<string>()
  for (const lote of lotes([...new Set(shortcodes)])) {
    const { data, error } = await sb.from('radar_vistos').select('ig_shortcode, resultado, visto_at').in('ig_shortcode', lote)
    falla('no se pudo leer radar_vistos', error)
    for (const f of (data ?? []) as Array<{ ig_shortcode: string; resultado: string | null; visto_at: string | null }>) {
      if (cuentaComoVisto(f, ahora)) out.add(f.ig_shortcode)
    }
  }
  return out
}

export type ResultadoVisto = 'publicado' | 'descartado_relevancia' | 'bajo_umbral' | 'error'

export async function marcarVisto(
  v: { shortcode: string; cuenta: string; multiplicador: number | null; resultado: ResultadoVisto; motivo: string | null; runId: string },
  sb: SupabaseClient = sb0(),
): Promise<void> {
  if (v.resultado === 'error') {
    // Un error repetido NO renueva visto_at: el plazo de reintento corre desde el primero.
    const { data: previo, error: e0 } = await sb.from('radar_vistos').select('resultado').eq('ig_shortcode', v.shortcode).maybeSingle()
    falla(`no se pudo leer ${v.shortcode} en radar_vistos`, e0)
    if ((previo as { resultado?: string } | null)?.resultado === 'error') {
      const { error: e1 } = await sb
        .from('radar_vistos')
        .update({ motivo: v.motivo?.slice(0, 500) ?? null, run_id: v.runId })
        .eq('ig_shortcode', v.shortcode)
      falla(`no se pudo marcar ${v.shortcode} como visto`, e1)
      return
    }
  }
  const { error } = await sb.from('radar_vistos').upsert(
    {
      ig_shortcode: v.shortcode,
      cuenta: sinArroba(v.cuenta),
      multiplicador: v.multiplicador == null ? null : Math.round(v.multiplicador * 100) / 100,
      resultado: v.resultado,
      motivo: v.motivo?.slice(0, 500) ?? null,
      run_id: v.runId,
      visto_at: new Date().toISOString(),
    },
    { onConflict: 'ig_shortcode' },
  )
  falla(`no se pudo marcar ${v.shortcode} como visto`, error)
}

// ---------- video_refs ----------

/**
 * Publicadas por el radar en los últimos 7 días, separadas para la regla 80/20.
 * El 80 % es contenido inmobiliario ARGENTINO: `inmobiliario_otro_pais` cuenta en el 20 %
 * junto con `formato_otro_rubro` (misma regla que `mezcla.ts`).
 */
export async function semanaPublicada(ahora: Date = new Date(), sb: SupabaseClient = sb0()): Promise<{ inmobiliarias: number; otras: number }> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000).toISOString()
  const contar = async (categorias: string[]) => {
    const { count, error } = await sb
      .from('video_refs')
      .select('id', { count: 'exact', head: true })
      .eq('fuente', 'radar')
      .gte('created_at', desde)
      .in('categoria', categorias)
    falla('no se pudo contar la semana publicada', error)
    return count ?? 0
  }
  return {
    inmobiliarias: await contar(['inmobiliario_ar']),
    otras: await contar(['inmobiliario_otro_pais', 'formato_otro_rubro']),
  }
}

/** Las últimas descartadas a mano ("No sirve"), como ejemplos para el filtro. */
export async function ejemplosNoSirve(n = 20, sb: SupabaseClient = sb0()): Promise<string[]> {
  const { data, error } = await sb
    .from('video_refs')
    .select('tema, no_sirve_motivo')
    .not('no_sirve_at', 'is', null)
    .order('no_sirve_at', { ascending: false })
    .limit(n)
  falla('no se pudieron leer los ejemplos de "No sirve"', error)
  return ((data ?? []) as Array<{ tema: string | null; no_sirve_motivo: string | null }>).map(
    (f) => `${f.tema ?? '(sin tema)'} — ${f.no_sirve_motivo?.trim() || 'sin motivo'}`,
  )
}

/** De estos shortcodes, cuáles ya tienen fila en `video_refs`. */
export async function refsExistentes(shortcodes: string[], sb: SupabaseClient = sb0()): Promise<Set<string>> {
  const out = new Set<string>()
  for (const lote of lotes([...new Set(shortcodes)])) {
    const { data, error } = await sb.from('video_refs').select('ig_shortcode').in('ig_shortcode', lote)
    falla('no se pudo leer video_refs', error)
    for (const f of (data ?? []) as Array<{ ig_shortcode: string }>) out.add(f.ig_shortcode)
  }
  return out
}

/**
 * Shortcodes que ya están en video_refs como referencia del radar CON video guardado: esos
 * sirven de ejemplo de una ola sin volver a bajarlos. Uno cargado a mano o sin video no.
 */
export async function refsConVideo(shortcodes: string[], sb: SupabaseClient = sb0()): Promise<Set<string>> {
  const out = new Set<string>()
  for (const lote of lotes([...new Set(shortcodes)])) {
    const { data, error } = await sb
      .from('video_refs')
      .select('ig_shortcode')
      .in('ig_shortcode', lote)
      .eq('fuente', 'radar')
      .not('video_storage_path', 'is', null)
    falla('no se pudo leer video_refs', error)
    for (const f of (data ?? []) as Array<{ ig_shortcode: string }>) out.add(f.ig_shortcode)
  }
  return out
}

/**
 * Inserta la referencia, o si el reel ya está, refresca SOLO las métricas.
 * Se hace en dos pasos (select → update/insert) porque el índice único es parcial
 * (`WHERE ig_shortcode IS NOT NULL`) y un upsert genérico pisaría columnas del equipo.
 */
export async function upsertVideoRef(fila: Record<string, unknown>, sb: SupabaseClient = sb0()): Promise<'insertada' | 'actualizada'> {
  const shortcode = fila.ig_shortcode
  if (typeof shortcode !== 'string' || !shortcode) throw new Error('upsertVideoRef: la fila no trae ig_shortcode')
  const { data, error } = await sb.from('video_refs').select('id').eq('ig_shortcode', shortcode).maybeSingle()
  falla('no se pudo leer video_refs', error)
  if (data) {
    const { error: e2 } = await sb.from('video_refs').update(soloMetricas(fila)).eq('id', (data as { id: string }).id)
    falla(`no se pudieron actualizar las métricas de ${shortcode}`, e2)
    return 'actualizada'
  }
  const { error: e3 } = await sb.from('video_refs').insert(fila)
  falla(`no se pudo guardar la referencia ${shortcode}`, e3)
  return 'insertada'
}


// ---------- clasificaciones (insumo de las olas) ----------

export interface FilaClasificado {
  shortcode: string
  cuenta: string
  clas: Clasificacion
  multiplicador: number | null
  vistas: number | null
  publicadoAt: string
  comentarios: string[]
}

const MAX_COMENTARIOS_GUARDADOS = 10

/** Guarda la clasificación de un reel (publicado o no) para detectar olas. Upsert por shortcode: re-correr no duplica. */
export async function guardarClasificado(f: FilaClasificado, sb: SupabaseClient = sb0()): Promise<void> {
  const fila = {
    ig_shortcode: f.shortcode,
    cuenta: sinArroba(f.cuenta),
    categoria: f.clas.categoria,
    tema_categoria: f.clas.tema,
    tema_detalle: f.clas.temaDetalle,
    puntaje: f.clas.puntaje,
    multiplicador: f.multiplicador == null ? null : Math.round(f.multiplicador * 100) / 100,
    vistas: f.vistas,
    publicado_at: f.publicadoAt,
    comentarios: f.comentarios.slice(0, MAX_COMENTARIOS_GUARDADOS),
    clasificado_at: new Date().toISOString(),
  }
  const { error } = await sb.from('radar_clasificados').upsert(fila, { onConflict: 'ig_shortcode' })
  falla(`no se pudo guardar la clasificación de ${f.shortcode}`, error)
}

/** El formato lo calcula el análisis, que solo corre para los publicados: se completa después. */
export async function completarFormato(shortcode: string, formato: string, sb: SupabaseClient = sb0()): Promise<void> {
  const { error } = await sb.from('radar_clasificados').update({ formato }).eq('ig_shortcode', shortcode)
  falla(`no se pudo guardar el formato de ${shortcode}`, error)
}


// ---------- olas (tendencias) ----------

const COLUMNAS_VENTANA =
  'ig_shortcode, cuenta, categoria, tema_categoria, tema_detalle, multiplicador, vistas, publicado_at, comentarios, formato'

/** Tope de reels que se le mandan a la IA. Es el mismo valor que MAX_REELS_AGRUPAR (radar/ia/agrupar.ts),
 *  duplicado acá porque agrupar.ts importa db.ts y un import acá armaría un ciclo. Se pasa por parámetro. */
const LIMITE_VENTANA = 200

const numONull = (v: unknown): number | null => (v == null ? null : Number(v))

function aReelVentana(f: Record<string, unknown>): ReelVentana {
  return {
    shortcode: f.ig_shortcode as string,
    cuenta: sinArroba(f.cuenta as string),
    categoria: f.categoria as ReelVentana['categoria'],
    temaCategoria: (f.tema_categoria as ReelVentana['temaCategoria']) ?? null,
    temaDetalle: (f.tema_detalle as string) ?? '',
    multiplicador: numONull(f.multiplicador),
    vistas: numONull(f.vistas),
    publicadoAt: f.publicado_at as string,
    comentarios: Array.isArray(f.comentarios) ? f.comentarios.filter((c): c is string => typeof c === 'string') : [],
    formato: (f.formato as string | null) ?? null,
  }
}

/** Reels clasificados (menos los "no sirve") publicados desde `desde`, los más nuevos primero. */
export async function leerVentana(desde: Date, sb: SupabaseClient = sb0(), limite = LIMITE_VENTANA): Promise<ReelVentana[]> {
  const { data, error } = await sb
    .from('radar_clasificados')
    .select(COLUMNAS_VENTANA)
    .neq('categoria', 'no_sirve')
    // Sin tema concreto no se puede agrupar: queda afuera de la ventana.
    .neq('tema_detalle', '')
    .gte('publicado_at', desde.toISOString())
    .order('publicado_at', { ascending: false })
    .limit(limite)
  falla('no se pudo leer la ventana de clasificados', error)
  return ((data ?? []) as Array<Record<string, unknown>>).map(aReelVentana)
}

/** Clasificados por shortcode (los reels viejos de olas activas que ya no están en la ventana). */
export async function leerClasificados(shortcodes: string[], sb: SupabaseClient = sb0()): Promise<ReelVentana[]> {
  const out: ReelVentana[] = []
  for (const lote of lotes(shortcodes)) {
    const { data, error } = await sb.from('radar_clasificados').select(COLUMNAS_VENTANA).in('ig_shortcode', lote)
    falla('no se pudieron leer los clasificados', error)
    out.push(...((data ?? []) as Array<Record<string, unknown>>).map(aReelVentana))
  }
  return out
}

export async function leerOlas(estados: EstadoOla[], sb: SupabaseClient = sb0()): Promise<OlaGuardada[]> {
  const { data, error } = await sb
    .from('radar_olas')
    .select('id, tipo, titulo, resumen, estado, shortcodes, ejemplos, cuentas, ultima_vez')
    .in('estado', estados)
  falla('no se pudieron leer las olas', error)
  return ((data ?? []) as Array<Record<string, unknown>>).map((f) => ({
    id: f.id as string,
    tipo: f.tipo as OlaGuardada['tipo'],
    titulo: f.titulo as string,
    resumen: f.resumen as string,
    estado: f.estado as EstadoOla,
    shortcodes: (f.shortcodes as string[] | null) ?? [],
    ejemplos: (f.ejemplos as string[] | null) ?? [],
    cuentas: Number(f.cuentas ?? 0),
    ultimaVez: f.ultima_vez as string,
  }))
}

/** Inserta una ola nueva (id null) o actualiza una existente. El update filtra por `estado='activa'`
 *  para no pisar una que Julián ocultó mientras corría el radar: si no matchea nada, no es error
 *  (devuelve el id igual y lo loguea quien llama). */
export async function guardarOla(o: OlaDecidida, runId: string, sb: SupabaseClient = sb0()): Promise<string> {
  const fila = {
    tipo: o.tipo,
    titulo: o.titulo,
    resumen: o.resumen,
    preguntas_gente: o.preguntasGente,
    adaptacion_diego: o.adaptacionDiego,
    shortcodes: o.shortcodes,
    ejemplos: o.ejemplos,
    cuentas: o.cuentas,
    primera_vez: o.primeraVez,
    ultima_vez: o.ultimaVez,
    cuentas_ultimos_3_dias: o.cuentasUltimos3Dias,
    run_id: runId,
    updated_at: new Date().toISOString(),
  }
  if (o.id === null) {
    const { data, error } = await sb.from('radar_olas').insert({ ...fila, estado: 'activa' }).select('id')
    falla(`no se pudo guardar la ola "${o.titulo}"`, error)
    const id = (data as Array<{ id: string }> | null)?.[0]?.id
    if (!id) throw new Error(`no se pudo guardar la ola "${o.titulo}": la base no devolvió el id`)
    return id
  }
  const { error } = await sb.from('radar_olas').update(fila).eq('id', o.id).eq('estado', 'activa').select('id')
  falla(`no se pudo actualizar la ola "${o.titulo}"`, error)
  return o.id
}

/** Marca como terminadas las olas activas indicadas (una oculta o ya terminada no se toca). */
export async function terminarOlas(ids: string[], sb: SupabaseClient = sb0()): Promise<void> {
  if (ids.length === 0) return
  const { error } = await sb
    .from('radar_olas')
    .update({ estado: 'terminada', updated_at: new Date().toISOString() })
    .in('id', ids)
    .eq('estado', 'activa')
  falla('no se pudieron terminar las olas', error)
}
