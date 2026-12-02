// Medios del radar: bajar el reel con la sesión del robot, comprimirlo, subirlo al bucket
// privado `video-refs` para que la plataforma lo reproduzca, y limpiar lo que ya no sirve.

import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { SupabaseClient } from '@supabase/supabase-js'
import { refsExistentes, supabaseAdmin } from './db'
import type { EstadoOla } from './olas/tipos'

const execFileP = promisify(execFile)

const BUCKET = 'video-refs'
const TIMEOUT_MS = 120_000
const RE_SHORTCODE = /^[A-Za-z0-9_-]{5,40}$/
const DIAS_RETENCION = 120
const DIAS_RETENCION_OLAS = 30

const ytdlp = () => process.env.RADAR_YTDLP_BIN ?? '/opt/homebrew/bin/yt-dlp'
const ffmpeg = () => process.env.RADAR_FFMPEG_BIN ?? '/opt/homebrew/bin/ffmpeg'

export type Correr = (bin: string, args: string[]) => Promise<void>

async function correr(bin: string, args: string[]): Promise<void> {
  try {
    await execFileP(bin, args, { timeout: TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 })
  } catch (e) {
    // El mensaje de execFile incluye los argumentos (con la ruta de cookies, no su contenido): se recorta.
    const err = e as { message?: string; stderr?: string }
    const detalle = (err.stderr ?? err.message ?? 'error').toString().trim().split('\n').slice(-3).join(' | ')
    throw new Error(`${bin.split('/').pop()} falló: ${detalle.slice(0, 400)}`)
  }
}

/**
 * Baja el reel, lo comprime y sube video + portada al bucket.
 *
 * PROPIEDAD DE LOS ARCHIVOS: el mp4 comprimido (`mp4Local`) queda en disco para que la
 * Task 7 saque cuadros y transcripción; lo BORRA el orquestador cuando termina. Acá se
 * borra solo la descarga cruda. El archivo de cookies es del que llama: nunca se toca.
 */
export async function bajarYSubir(
  shortcode: string,
  cookiesPath: string,
  deps: { correr?: Correr; sb?: SupabaseClient } = {},
): Promise<{ videoPath: string; portadaPath: string | null; mp4Local: string }> {
  if (!RE_SHORTCODE.test(shortcode)) throw new Error(`shortcode inválido: ${JSON.stringify(shortcode)}`)

  const run = deps.correr ?? correr
  const dir = join(homedir(), '.radar-referencias', 'tmp', `medios-${shortcode}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const crudo = join(dir, 'crudo.mp4')
  const comprimido = join(dir, 'video.mp4')
  const portada = join(dir, 'portada.jpg')

  try {
    await run(ytdlp(), [
      '--cookies', cookiesPath,
      '-f', 'best[ext=mp4]/best',
      '--no-playlist',
      '-o', crudo,
      `https://www.instagram.com/reel/${shortcode}/`,
    ])
    await run(ffmpeg(), [
      '-y', '-i', crudo,
      '-vf', "scale='if(gt(iw,ih),1280,-2)':'if(gt(iw,ih),-2,1280)'",
      '-c:v', 'libx264', '-crf', '28', '-preset', 'veryfast',
      '-c:a', 'aac', '-b:a', '96k',
      '-movflags', '+faststart',
      comprimido,
    ])
    rmSync(crudo, { force: true })

    // La portada es accesoria: si falla, el video igual sirve.
    let hayPortada = true
    try {
      await run(ffmpeg(), ['-y', '-ss', '1', '-i', comprimido, '-frames:v', '1', '-q:v', '3', portada])
      if (statSync(portada).size === 0) hayPortada = false
    } catch {
      hayPortada = false
    }

    const sb = deps.sb ?? supabaseAdmin()
    const videoPath = `radar/${shortcode}.mp4`
    const { error: errV } = await sb.storage
      .from(BUCKET)
      .upload(videoPath, readFileSync(comprimido), { contentType: 'video/mp4', upsert: true })
    if (errV) throw new Error(`no se pudo subir el video: ${errV.message}`)

    let portadaPath: string | null = null
    if (hayPortada) {
      const ruta = `radar/${shortcode}.jpg`
      const { error: errP } = await sb.storage
        .from(BUCKET)
        .upload(ruta, readFileSync(portada), { contentType: 'image/jpeg', upsert: true })
      if (errP) console.warn(`[medios] portada no subida (${shortcode}): ${errP.message}`)
      else portadaPath = ruta
    }
    rmSync(portada, { force: true })
    return { videoPath, portadaPath, mp4Local: comprimido }
  } catch (e) {
    // Cualquier fallo: no dejar el mp4/jpg en disco (el orquestador nunca recibe mp4Local).
    rmSync(dir, { recursive: true, force: true })
    throw e
  }
}

// ---------- retención ----------

export type FilaRetencion = {
  id: string
  video_storage_path: string | null
  oculta: boolean
  no_sirve_at: string | null
  estado_uso: string
  created_at: string
}

/**
 * Filas cuyo video hay que borrar: ocultas, marcadas "no sirve", o con más de 120 días y
 * sin usar. Una referencia `usada` (o en curso) se conserva aunque sea vieja.
 */
export function filasParaLimpiar(filas: FilaRetencion[], ahora: Date = new Date()): FilaRetencion[] {
  const corte = ahora.getTime() - DIAS_RETENCION * 86_400_000
  return filas.filter((f) => {
    if (!f.video_storage_path) return false
    if (f.oculta || f.no_sirve_at) return true
    return f.estado_uso === 'sin_usar' && new Date(f.created_at).getTime() < corte
  })
}

export type OlaRetencion = {
  id: string
  estado: EstadoOla
  updated_at: string
  ejemplos: string[]
  ejemplos_limpios_at: string | null
}

/**
 * Olas viejas cuyos videos de ejemplo hay que borrar. Califica una ola `terminada` u `oculta`,
 * sin marcar y con `updated_at` de hace MÁS de 30 días. Sus shortcodes se borran salvo que
 * estén en `video_refs` o sean ejemplo de una ola `activa`. La ola se marca igual aunque todos
 * queden protegidos (así no se reevalúa todos los días).
 */
export function ejemplosParaLimpiar(
  olas: OlaRetencion[],
  enVideoRefs: Set<string>,
  ahora: Date,
): { ids: string[]; shortcodes: string[] } {
  const corte = ahora.getTime() - DIAS_RETENCION_OLAS * 86_400_000
  const deActivas = new Set(olas.filter((o) => o.estado === 'activa').flatMap((o) => o.ejemplos))
  const ids: string[] = []
  const shortcodes = new Set<string>()
  for (const o of olas) {
    if (o.estado !== 'terminada' && o.estado !== 'oculta') continue
    if (o.ejemplos_limpios_at) continue
    if (!(new Date(o.updated_at).getTime() < corte)) continue
    ids.push(o.id)
    for (const sc of o.ejemplos) {
      if (!enVideoRefs.has(sc) && !deActivas.has(sc)) shortcodes.add(sc)
    }
  }
  return { ids, shortcodes: [...shortcodes] }
}

/** Borra del Storage los videos que ya no sirven y anula la columna. Devuelve cuántos. */
export async function limpiarRetencion(sb: SupabaseClient = supabaseAdmin()): Promise<number> {
  const { data, error } = await sb
    .from('video_refs')
    .select('id, video_storage_path, oculta, no_sirve_at, estado_uso, created_at')
    .eq('fuente', 'radar')
    .not('video_storage_path', 'is', null)
  if (error) throw new Error(`retención: no se pudo leer video_refs: ${error.message}`)

  const aBorrar = filasParaLimpiar((data ?? []) as FilaRetencion[])
  let borradas = 0
  for (let i = 0; i < aBorrar.length; i += 50) {
    const lote = aBorrar.slice(i, i + 50)
    // Solo el video: la portada (jpg) y la fila se conservan.
    const rutas = lote.map((f) => f.video_storage_path as string)
    const { error: errR } = await sb.storage.from(BUCKET).remove(rutas)
    if (errR) throw new Error(`retención: no se pudo borrar del Storage: ${errR.message}`)
    const { error: errU } = await sb
      .from('video_refs')
      .update({ video_storage_path: null })
      .in('id', lote.map((f) => f.id))
    if (errU) throw new Error(`retención: no se pudo anular la columna: ${errU.message}`)
    borradas += lote.length
  }

  // Videos de ejemplo de olas viejas. Los shortcodes quedan en `ejemplos` (la portada sigue
  // sirviendo): la ola se marca con `ejemplos_limpios_at` para no repetir el borrado.
  const { data: dataOlas, error: errO } = await sb
    .from('radar_olas')
    .select('id, estado, updated_at, ejemplos, ejemplos_limpios_at')
  if (errO) throw new Error(`retención: no se pudo leer radar_olas: ${errO.message}`)
  const olas = ((dataOlas ?? []) as OlaRetencion[]).map((o) => ({ ...o, ejemplos: o.ejemplos ?? [] }))
  const candidatos = olas.filter((o) => o.estado !== 'activa' && !o.ejemplos_limpios_at).flatMap((o) => o.ejemplos)
  const enVideoRefs = candidatos.length ? await refsExistentes(candidatos, sb) : new Set<string>()
  const { ids, shortcodes } = ejemplosParaLimpiar(olas, enVideoRefs, new Date())

  // Nunca se arma una ruta de Storage con un string raro.
  const rutas = shortcodes.filter((sc) => RE_SHORTCODE.test(sc)).map((sc) => `radar/${sc}.mp4`)
  for (let i = 0; i < rutas.length; i += 50) {
    const { error: errR } = await sb.storage.from(BUCKET).remove(rutas.slice(i, i + 50))
    if (errR) throw new Error(`retención: no se pudo borrar videos de olas: ${errR.message}`)
  }
  if (ids.length) {
    const { error: errM } = await sb
      .from('radar_olas')
      .update({ ejemplos_limpios_at: new Date().toISOString() })
      .in('id', ids)
    if (errM) throw new Error(`retención: no se pudo marcar las olas: ${errM.message}`)
  }
  return borradas + rutas.length
}
