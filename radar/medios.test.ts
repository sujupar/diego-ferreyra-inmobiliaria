import { describe, expect, it, vi } from 'vitest'
import { writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { bajarYSubir, ejemplosParaLimpiar, filasParaLimpiar, limpiarRetencion, type FilaRetencion } from './medios'

const AHORA = new Date('2026-11-28T12:00:00Z')
const fila = (o: Partial<FilaRetencion>): FilaRetencion => ({
  id: 'x', video_storage_path: 'radar/a.mp4', oculta: false, no_sirve_at: null,
  estado_uso: 'sin_usar', created_at: '2026-11-01T00:00:00Z', ...o,
})

describe('filasParaLimpiar', () => {
  it('limpia ocultas', () => expect(filasParaLimpiar([fila({ oculta: true })], AHORA)).toHaveLength(1))
  it('limpia las marcadas no sirve', () =>
    expect(filasParaLimpiar([fila({ no_sirve_at: '2026-11-20T00:00:00Z' })], AHORA)).toHaveLength(1))
  it('limpia sin_usar de más de 120 días', () =>
    expect(filasParaLimpiar([fila({ created_at: '2026-07-01T00:00:00Z' })], AHORA)).toHaveLength(1))
  it('conserva sin_usar reciente', () => expect(filasParaLimpiar([fila({})], AHORA)).toHaveLength(0))
  it('conserva una usada aunque sea vieja', () =>
    expect(filasParaLimpiar([fila({ estado_uso: 'usada', created_at: '2026-01-01T00:00:00Z' })], AHORA)).toHaveLength(0))
  it('ignora filas sin video', () =>
    expect(filasParaLimpiar([fila({ oculta: true, video_storage_path: null })], AHORA)).toHaveLength(0))
})

describe('limpiarRetencion', () => {
  it('borra solo el .mp4 del storage y anula la columna', async () => {
    const filas = [
      fila({ id: 'a', oculta: true, video_storage_path: 'radar/AAAAA.mp4' }),
      fila({ id: 'b', video_storage_path: 'radar/BBBBB.mp4' }), // reciente: se conserva
    ]
    const remove = vi.fn().mockResolvedValue({ error: null })
    const inFn = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ in: inFn })
    const sb: any = {
      from: (t: string) =>
        t === 'video_refs'
          ? { select: () => ({ eq: () => ({ not: () => Promise.resolve({ data: filas, error: null }) }) }), update }
          : t === 'radar_olas'
            ? { select: () => Promise.resolve({ data: [], error: null }) }
            : undefined,
      storage: { from: () => ({ remove }) },
    }
    expect(await limpiarRetencion(sb)).toBe(1)
    expect(remove).toHaveBeenCalledWith(['radar/AAAAA.mp4'])
    expect(update).toHaveBeenCalledWith({ video_storage_path: null })
    expect(inFn).toHaveBeenCalledWith('id', ['a'])
  })
})

describe('ejemplosParaLimpiar', () => {
  const ola = (o: Partial<Parameters<typeof ejemplosParaLimpiar>[0][number]>) => ({
    id: 'o1', estado: 'terminada' as const, updated_at: '2026-10-28T00:00:00Z', // hace 31 días
    ejemplos: ['AAAAA'], ejemplos_limpios_at: null, ...o,
  })
  const ninguno = new Set<string>()
  it('terminada de hace 31 días: se limpia', () =>
    expect(ejemplosParaLimpiar([ola({})], ninguno, AHORA)).toEqual({ ids: ['o1'], shortcodes: ['AAAAA'] }))
  it('terminada de hace 29 días: no', () =>
    expect(ejemplosParaLimpiar([ola({ updated_at: '2026-10-30T12:00:00Z' })], ninguno, AHORA)).toEqual({ ids: [], shortcodes: [] }))
  it('oculta vieja: sí', () =>
    expect(ejemplosParaLimpiar([ola({ estado: 'oculta' })], ninguno, AHORA).shortcodes).toEqual(['AAAAA']))
  it('shortcode en video_refs: no se borra, pero la ola se marca', () =>
    expect(ejemplosParaLimpiar([ola({})], new Set(['AAAAA']), AHORA)).toEqual({ ids: ['o1'], shortcodes: [] }))
  it('shortcode que es ejemplo de una activa: no se borra', () =>
    expect(
      ejemplosParaLimpiar([ola({}), ola({ id: 'o2', estado: 'activa', updated_at: '2026-11-27T00:00:00Z' })], ninguno, AHORA),
    ).toEqual({ ids: ['o1'], shortcodes: [] }))
  it('ya marcada: se saltea', () =>
    expect(ejemplosParaLimpiar([ola({ ejemplos_limpios_at: '2026-11-01T00:00:00Z' })], ninguno, AHORA)).toEqual({ ids: [], shortcodes: [] }))
  it('una activa vieja nunca se limpia', () =>
    expect(ejemplosParaLimpiar([ola({ estado: 'activa' })], ninguno, AHORA)).toEqual({ ids: [], shortcodes: [] }))
  it('deduplica shortcodes entre olas', () =>
    expect(
      ejemplosParaLimpiar([ola({}), ola({ id: 'o2', ejemplos: ['AAAAA', 'BBBBB'] })], ninguno, AHORA).shortcodes,
    ).toEqual(['AAAAA', 'BBBBB']))
})

describe('limpiarRetencion: videos de ejemplo de olas viejas', () => {
  it('borra el .mp4 (nunca el .jpg), marca la ola y suma al total', async () => {
    const remove = vi.fn().mockResolvedValue({ error: null })
    const updIn = vi.fn().mockResolvedValue({ error: null })
    const updOla = vi.fn().mockReturnValue({ in: updIn })
    const olas = [
      { id: 'o1', estado: 'terminada', updated_at: '2026-10-01T00:00:00Z', ejemplos: ['AAAAA', 'BBBBB', 'raro/../x'], ejemplos_limpios_at: null },
    ]
    const sb: any = {
      from: (t: string) =>
        t === 'video_refs'
          ? {
              select: (cols: string) =>
                cols === 'ig_shortcode'
                  ? { in: () => Promise.resolve({ data: [{ ig_shortcode: 'BBBBB' }], error: null }) }
                  : { eq: () => ({ not: () => Promise.resolve({ data: [], error: null }) }) },
            }
          : { select: () => Promise.resolve({ data: olas, error: null }), update: updOla },
      storage: { from: () => ({ remove }) },
    }
    expect(await limpiarRetencion(sb)).toBe(1)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith(['radar/AAAAA.mp4'])
    expect(updOla.mock.calls[0][0]).toHaveProperty('ejemplos_limpios_at')
    expect(updIn).toHaveBeenCalledWith('id', ['o1'])
  })
})

describe('bajarYSubir', () => {
  const dir = join(homedir(), '.radar-referencias', 'tmp', 'medios-TESTx1')
  const correr = async (_b: string, args: string[]) => {
    // yt-dlp escribe en -o; ffmpeg, en su último argumento.
    writeFileSync(args.includes('-o') ? args[args.indexOf('-o') + 1] : args[args.length - 1], 'x')
  }
  it('si falla la subida del video, borra el temporal y relanza', async () => {
    const sb: any = { storage: { from: () => ({ upload: async () => ({ error: { message: 'boom' } }) }) } }
    await expect(bajarYSubir('TESTx1', '/dev/null', { correr, sb })).rejects.toThrow(/boom/)
    expect(existsSync(dir)).toBe(false)
  })
  it('camino feliz: conserva video.mp4 y devuelve los paths', async () => {
    const sb: any = { storage: { from: () => ({ upload: async () => ({ error: null }) }) } }
    const r = await bajarYSubir('TESTx1', '/dev/null', { correr, sb })
    expect(r.videoPath).toBe('radar/TESTx1.mp4')
    expect(r.portadaPath).toBe('radar/TESTx1.jpg')
    expect(existsSync(r.mp4Local)).toBe(true)
    const { rmSync } = await import('node:fs')
    rmSync(dir, { recursive: true, force: true })
  })
})
