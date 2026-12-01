// @vitest-environment happy-dom
/**
 * Video de bienvenida (tasacion-video-bienvenida, D4): el reproductor de las landings acepta una
 * identidad fija (`anonId`) y avisa los segundos reproducidos. Sin esas props tiene que seguir
 * midiendo EXACTAMENTE como hoy (con la cookie del navegador): lo usan las landings pagas.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react'

vi.mock('next/image', () => ({ default: () => null }))
vi.mock('@/lib/funnel/anon-id', () => ({ getOrCreateAnonId: () => 'cookie-del-navegador' }))
vi.mock('@/lib/funnel/heatmap-preview', () => ({ isHeatmapPreview: () => false }))

import { FunnelClickToPlayVideo } from './FunnelClickToPlayVideo'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let cont: HTMLDivElement
let root: Root
let enviados: Array<Record<string, unknown>>

beforeEach(() => {
  enviados = []
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: { body?: string }) => {
    if (init?.body) enviados.push(JSON.parse(init.body))
    return new Response('{}')
  }))
  // El flush final usa sendBeacon: en happy-dom saldría de verdad contra localhost.
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (_url: string, data: Blob) => {
      void data.text().then((t) => enviados.push(JSON.parse(t)))
      return true
    },
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {})
  cont = document.createElement('div')
  document.body.appendChild(cont)
  root = createRoot(cont)
})

afterEach(() => {
  act(() => root.unmount())
  cont.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function video(): HTMLVideoElement {
  const v = cont.querySelector('video')
  if (!v) throw new Error('sin <video>')
  return v
}

function tocarPlay() {
  const b = cont.querySelector('button[aria-label="Reproducir video"]') as HTMLButtonElement | null
  if (!b) throw new Error('sin botón de play')
  act(() => { b.click() })
}

function disparar(v: HTMLVideoElement, evento: string, currentTime?: number, paused = false) {
  if (currentTime !== undefined) Object.defineProperty(v, 'currentTime', { configurable: true, value: currentTime })
  Object.defineProperty(v, 'paused', { configurable: true, value: paused })
  act(() => { v.dispatchEvent(new Event(evento)) })
}

describe('identidad de la medición', () => {
  it('con anonId, la medición viaja con esa identidad y no con la cookie', () => {
    act(() => root.render(<FunnelClickToPlayVideo src="/v.mp4" trackKey="bienvenida-tasacion-v1" anonId="bv:k7Hq2mXb9T" vslBar />))
    tocarPlay()
    disparar(video(), 'playing', 0)
    expect(enviados.at(-1)).toMatchObject({ anonId: 'bv:k7Hq2mXb9T', videoKey: 'bienvenida-tasacion-v1', funnel: null })
  })

  it('sin anonId, sigue usando la cookie del navegador (las landings no cambian)', () => {
    act(() => root.render(<FunnelClickToPlayVideo src="/v.mp4" trackKey="hero-tasacion" funnel="tasacion" />))
    tocarPlay()
    disparar(video(), 'playing', 0)
    expect(enviados.at(-1)).toMatchObject({ anonId: 'cookie-del-navegador', funnel: 'tasacion' })
  })

  it('sin trackKey no se manda nada (la vista del equipo)', () => {
    act(() => root.render(<FunnelClickToPlayVideo src="/v.mp4" anonId="bv:k7Hq2mXb9T" vslBar />))
    tocarPlay()
    disparar(video(), 'playing', 0)
    expect(enviados).toEqual([])
  })
})

describe('segundos reproducidos', () => {
  it('suma la reproducción normal y no los saltos', () => {
    const avisos: number[] = []
    act(() => root.render(<FunnelClickToPlayVideo src="/v.mp4" vslBar onSegundosReproducidos={(s) => avisos.push(s)} />))
    const v = video()
    disparar(v, 'timeupdate', 0)
    disparar(v, 'timeupdate', 1)
    disparar(v, 'timeupdate', 2)
    disparar(v, 'timeupdate', 300) // adelantó
    disparar(v, 'timeupdate', 301)
    expect(avisos.at(-1)).toBeCloseTo(3)
  })

  it('en pausa no suma', () => {
    const avisos: number[] = []
    act(() => root.render(<FunnelClickToPlayVideo src="/v.mp4" vslBar onSegundosReproducidos={(s) => avisos.push(s)} />))
    const v = video()
    disparar(v, 'timeupdate', 10, true)
    disparar(v, 'timeupdate', 11, true)
    expect(avisos).toEqual([])
  })
})

describe('arranque automático en silencio (página del video de bienvenida)', () => {
  it('arranca solo, sin sonido, y mientras tanto no mide nada', async () => {
    // `enviados` puede recibir tarde el envío final de la prueba anterior (sendBeacon lee el
    // Blob de forma asincrónica): acá se miran las llamadas, que son sincrónicas.
    const beacon = vi.fn(() => true)
    Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: beacon })
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockClear()
    // Las pruebas anteriores dejan un envío "pendiente" guardado en el navegador, que el
    // reproductor reenvía al montarse (es el respaldo de video-pendiente): se limpia.
    localStorage.clear()
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {})
    await act(async () => root.render(<FunnelClickToPlayVideo src="/v.mp4" trackKey="bienvenida-tasacion-v1" anonId="bv:k7Hq2mXb9T" vslBar autoplaySilenciado />))
    expect(play).toHaveBeenCalledTimes(1)
    expect(video().muted).toBe(true)
    expect(cont.querySelector('button[aria-label="Escuchar el video desde el principio"]')).not.toBeNull()
    expect(cont.querySelector('button[aria-label="Reproducir video"]')).toBeNull()
    disparar(video(), 'playing', 0)
    disparar(video(), 'pause', 20, true)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(beacon).not.toHaveBeenCalled()
  })

  it('al tocarlo vuelve al principio con sonido, y ahí sí se mide como un play', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {})
    const load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    await act(async () => root.render(<FunnelClickToPlayVideo src="/v.mp4" trackKey="bienvenida-tasacion-v1" anonId="bv:k7Hq2mXb9T" vslBar autoplaySilenciado />))
    const b = cont.querySelector('button[aria-label="Escuchar el video desde el principio"]') as HTMLButtonElement
    await act(async () => { b.click() })
    expect(load).toHaveBeenCalled()
    expect(video().muted).toBe(false)
    expect(play).toHaveBeenCalledTimes(2)
    disparar(video(), 'playing', 0)
    expect(enviados.at(-1)).toMatchObject({ anonId: 'bv:k7Hq2mXb9T', playIntents: 1, playbackStarted: true })
  })

  it('si el navegador no lo deja arrancar solo, queda el botón de play de siempre', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => { throw new Error('NotAllowedError') })
    await act(async () => root.render(<FunnelClickToPlayVideo src="/v.mp4" vslBar autoplaySilenciado />))
    expect(cont.querySelector('button[aria-label="Reproducir video"]')).not.toBeNull()
    expect(video().muted).toBe(false)
  })

  it('sin la opción, no arranca solo (las landings pagas no cambian)', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {})
    await act(async () => root.render(<FunnelClickToPlayVideo src="/v.mp4" vslBar />))
    expect(play).not.toHaveBeenCalled()
  })
})
