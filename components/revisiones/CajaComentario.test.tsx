// @vitest-environment happy-dom
// La caja de comentario de la revisión (revision-flujo-whatsapp): autoguardado y estados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CajaComentario, olvidarRecuerdo, useAutoguardado, type Resultado } from './CajaComentario'
import { renderHook } from '@testing-library/react'

const pedidos: { url: string; body: unknown }[] = []
let status = 200
beforeEach(() => {
  olvidarRecuerdo()
  pedidos.length = 0
  status = 200
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push({ url, body: JSON.parse(String(init?.body)) })
    return new Response(JSON.stringify({ ok: status === 200 }), { status })
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

const caja = (inicial = '') => render(
  <CajaComentario revision="flujo-whatsapp-tasaciones" item="paso-1" inicial={inicial} yo="yo" max={3000}
    otros={[{ autor: 'Diego Ferreyra', texto: 'Esto me gusta', actualizado_en: '2026-12-11T15:00:00Z' }]} />,
)

describe('caja de comentario', () => {
  it('con destino (enlace privado) guarda en esa ruta y no en la de sesión', async () => {
    vi.useFakeTimers()
    render(<CajaComentario revision="flujo-whatsapp-tasaciones" item="general" inicial="" yo="d" max={10000} destino="/api/public/revision/TOKEN/comentarios" />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Desde el enlace' } })
    await act(async () => { await vi.advanceTimersByTimeAsync(800) })
    expect(pedidos.map((p) => p.url)).toEqual(['/api/public/revision/TOKEN/comentarios'])
  })
  it('muestra lo que ya había escrito y los comentarios de los demás', () => {
    caja('mi idea')
    expect(screen.getByRole('textbox')).toHaveValue('mi idea')
    expect(screen.getByText('Esto me gusta')).toBeInTheDocument()
    expect(screen.getByText(/Diego Ferreyra/)).toBeInTheDocument()
  })
  it('guarda solo, una vez, después de dejar de escribir', async () => {
    vi.useFakeTimers()
    caja()
    const t = screen.getByRole('textbox')
    fireEvent.change(t, { target: { value: 'Mi' } })
    fireEvent.change(t, { target: { value: 'Mirá, cambiaría esto' } })
    expect(pedidos).toHaveLength(0)
    await act(async () => { await vi.advanceTimersByTimeAsync(800) })
    expect(pedidos).toEqual([{ url: '/api/revisiones/flujo-whatsapp-tasaciones/comentarios', body: { item: 'paso-1', texto: 'Mirá, cambiaría esto', version: expect.any(Number) } }])
    vi.useRealTimers()
    await waitFor(() => expect(screen.getByText('Guardado')).toBeInTheDocument())
  })
  it('al salir del campo guarda sin esperar; si no cambió nada, no vuelve a guardar', async () => {
    caja('igual')
    const t = screen.getByRole('textbox')
    fireEvent.blur(t)
    expect(pedidos).toHaveLength(0)
    fireEvent.change(t, { target: { value: 'nuevo' } })
    fireEvent.blur(t)
    await waitFor(() => expect(pedidos).toHaveLength(1))
  })
  it('si el servidor falla, avisa que no se guardó', async () => {
    status = 500
    caja()
    const t = screen.getByRole('textbox')
    fireEvent.change(t, { target: { value: 'x' } })
    fireEvent.blur(t)
    await waitFor(() => expect(screen.getByText(/No se pudo guardar/)).toBeInTheDocument())
  })
  it('al salir de la página, lo que falta guardar sale con keepalive', () => {
    const { unmount } = caja()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'sin guardar' } })
    unmount()
    expect(pedidos.map((p) => p.body)).toEqual([{ item: 'paso-1', texto: 'sin guardar', version: expect.any(Number) }])
    expect(vi.mocked(fetch).mock.calls[0][1]?.keepalive).toBe(true)
  })
})

describe('autoguardado de a uno', () => {
  function servidorLento() {
    const llamadas: { texto: string; resolver: (r: Resultado) => void }[] = []
    const fn = vi.fn((texto: string) => new Promise<Resultado>((res) => { llamadas.push({ texto, resolver: res }) }))
    return { fn, llamadas }
  }
  it('nunca hay dos guardados en viaje: el segundo sale cuando vuelve el primero', async () => {
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('a'); result.current.salir() })
    act(() => { result.current.cambiar('ab'); result.current.salir() })
    expect(s.fn).toHaveBeenCalledTimes(1)
    await act(async () => { s.llamadas[0].resolver('ok') })
    expect(s.llamadas.map((l) => l.texto)).toEqual(['a', 'ab'])
    await act(async () => { s.llamadas[1].resolver('ok') })
    expect(result.current.estado).toBe('guardado')
  })
  it('volver atrás mientras viaja un guardado también se guarda', async () => {
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, 'x'))
    act(() => { result.current.cambiar('xy'); result.current.salir() })
    act(() => { result.current.cambiar('x'); result.current.salir() })
    await act(async () => { s.llamadas[0].resolver('ok') })
    expect(s.llamadas.map((l) => l.texto)).toEqual(['xy', 'x'])
    await act(async () => { s.llamadas[1].resolver('ok') })
    expect(result.current.estado).toBe('guardado')
  })
})

describe('arreglos de la segunda auditoría', () => {
  function servidorLento() {
    const llamadas: { texto: string; version: number; keepalive?: boolean; resolver: (r: Resultado) => void }[] = []
    const fn = vi.fn((texto: string, version: number, o?: { keepalive?: boolean }) =>
      new Promise<Resultado>((res) => { llamadas.push({ texto, version, keepalive: o?.keepalive, resolver: res }) }))
    return { fn, llamadas }
  }
  it('al volver con "Atrás" muestra lo último escrito, no el texto viejo que tenía la página', async () => {
    const s = servidorLento()
    const a = renderHook(() => useAutoguardado(s.fn, 'viejo', { clave: 'r:atras' }))
    act(() => { a.result.current.cambiar('nuevo') })
    a.unmount() // sale de la página: se manda con keepalive
    // La página que Next tenía en memoria vuelve con el texto viejo como inicial.
    const b = renderHook(() => useAutoguardado(s.fn, 'viejo', { clave: 'r:atras' }))
    expect(b.result.current.texto).toBe('nuevo')
  })
  it('si la base tiene una versión más nueva (otro dispositivo), gana la base', () => {
    const s = servidorLento()
    const a = renderHook(() => useAutoguardado(s.fn, '', { clave: 'r:base' }))
    act(() => { a.result.current.cambiar('de esta pestaña') })
    a.unmount()
    const b = renderHook(() => useAutoguardado(s.fn, 'del celular', { clave: 'r:base', versionInicial: Date.now() + 60_000 }))
    expect(b.result.current.texto).toBe('del celular')
  })
  it('el reloj arranca por encima de la versión de la base aunque otro dispositivo vaya adelantado', () => {
    const s = servidorLento()
    const futuro = Date.now() + 600_000
    const { result } = renderHook(() => useAutoguardado(s.fn, 'del celular', { versionInicial: futuro }))
    act(() => { result.current.cambiar('desde acá'); result.current.salir() })
    expect(s.llamadas[0].version).toBeGreaterThan(futuro)
  })
  it('si la base tiene una versión más nueva, la caja no dice "Guardado"', async () => {
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('x'); result.current.salir() })
    await act(async () => { s.llamadas[0].resolver('conflicto') })
    expect(result.current.estado).toBe('conflicto')
  })
  it('sin sesión o sin permiso no reintenta; con la red caída reintenta con tope', async () => {
    vi.useFakeTimers()
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('x'); result.current.salir() })
    await act(async () => { s.llamadas[0].resolver('fallo') })
    await act(async () => { await vi.advanceTimersByTimeAsync(120_000) })
    expect(s.llamadas).toHaveLength(1)
    act(() => { result.current.cambiar('xy'); result.current.salir() })
    for (let i = 1; i < 20; i++) {
      const l = s.llamadas[i]
      if (!l) break
      await act(async () => { l.resolver('reintentar') })
      await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    }
    expect(s.llamadas).toHaveLength(1 + 1 + 6) // el primero, el de "xy" y 6 reintentos
  })
  it('si se cierra con un guardado fallando, reintenta una sola vez y para', async () => {
    vi.useFakeTimers()
    const s = servidorLento()
    const { result, unmount } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('x'); result.current.salir() })
    unmount()
    for (const l of [...s.llamadas]) await act(async () => { l.resolver('reintentar') })
    await act(async () => { await vi.advanceTimersByTimeAsync(600_000) })
    const n = s.llamadas.length
    for (const l of s.llamadas.slice(n - 1)) await act(async () => { l.resolver('reintentar') })
    await act(async () => { await vi.advanceTimersByTimeAsync(600_000) })
    expect(s.llamadas.length).toBe(n)
    expect(n).toBeLessThanOrEqual(3)
  })
  it('al cerrar con un guardado en viaje igual sale el keepalive', () => {
    const s = servidorLento()
    const { result, unmount } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('x'); result.current.salir() })
    unmount()
    expect(s.llamadas.map((l) => [l.texto, !!l.keepalive])).toEqual([['x', false], ['x', true]])
  })
  it('ocultar la pestaña y después dejar correr el timer termina en "Guardado", no en conflicto', async () => {
    vi.useFakeTimers()
    // Servidor de mentira con la misma regla que la base: acepta una versión igual o más nueva.
    let enBase = 0
    const fn = vi.fn(async (_t: string, v: number): Promise<Resultado> => {
      if (v >= enBase) { enBase = v; return 'ok' }
      return 'conflicto'
    })
    const { result } = renderHook(() => useAutoguardado(fn, ''))
    act(() => { result.current.cambiar('x') })
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    await act(async () => { await vi.advanceTimersByTimeAsync(800) })
    expect(fn).toHaveBeenCalledTimes(2)
    expect(result.current.estado).toBe('guardado')
  })
  it('lo que recuerda la pestaña es de cada persona', () => {
    const s = servidorLento()
    const a = renderHook(() => useAutoguardado(s.fn, '', { clave: 'ana:r:i' }))
    act(() => { a.result.current.cambiar('de Ana') })
    a.unmount()
    const b = renderHook(() => useAutoguardado(s.fn, '', { clave: 'beto:r:i' }))
    expect(b.result.current.texto).toBe('')
  })
  it('al ocultar y cerrar la pestaña sale un solo guardado con keepalive, con versión mayor', async () => {
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('a'); result.current.salir() })
    act(() => { result.current.cambiar('ab') })
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('pagehide'))
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    expect(s.llamadas.map((l) => [l.texto, !!l.keepalive])).toEqual([['a', false], ['ab', true]])
    expect(s.llamadas[1].version).toBeGreaterThan(s.llamadas[0].version)
  })
  it('si un guardado falla, se reintenta solo con lo último escrito', async () => {
    vi.useFakeTimers()
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('a'); result.current.salir() })
    act(() => { result.current.cambiar('ab') })
    await act(async () => { await vi.advanceTimersByTimeAsync(800) }) // el timer choca con el guardado en viaje
    await act(async () => { s.llamadas[0].resolver('reintentar') })
    expect(result.current.estado).toBe('error')
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000) })
    expect(s.llamadas.map((l) => l.texto)).toEqual(['a', 'ab'])
    await act(async () => { s.llamadas[1].resolver('ok') })
    expect(result.current.estado).toBe('guardado')
  })
})
