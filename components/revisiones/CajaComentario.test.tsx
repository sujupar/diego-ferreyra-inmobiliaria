// @vitest-environment happy-dom
// La caja de comentario de la revisión (revision-flujo-whatsapp): autoguardado y estados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CajaComentario, useAutoguardado } from './CajaComentario'
import { renderHook } from '@testing-library/react'

const pedidos: { url: string; body: unknown }[] = []
let status = 200
beforeEach(() => {
  pedidos.length = 0
  status = 200
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push({ url, body: JSON.parse(String(init?.body)) })
    return new Response(JSON.stringify({ ok: status === 200 }), { status })
  }))
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const caja = (inicial = '') => render(
  <CajaComentario revision="flujo-whatsapp-tasaciones" item="paso-1" inicial={inicial} max={3000}
    otros={[{ autor: 'Diego Ferreyra', texto: 'Esto me gusta', actualizado_en: '2026-12-11T15:00:00Z' }]} />,
)

describe('caja de comentario', () => {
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
    expect(pedidos).toEqual([{ url: '/api/revisiones/flujo-whatsapp-tasaciones/comentarios', body: { item: 'paso-1', texto: 'Mirá, cambiaría esto' } }])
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
    expect(pedidos.map((p) => p.body)).toEqual([{ item: 'paso-1', texto: 'sin guardar' }])
    expect(vi.mocked(fetch).mock.calls[0][1]?.keepalive).toBe(true)
  })
})

describe('autoguardado de a uno', () => {
  function servidorLento() {
    const llamadas: { texto: string; resolver: (ok: boolean) => void }[] = []
    const fn = vi.fn((texto: string) => new Promise<boolean>((res) => { llamadas.push({ texto, resolver: res }) }))
    return { fn, llamadas }
  }
  it('nunca hay dos guardados en viaje: el segundo sale cuando vuelve el primero', async () => {
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, ''))
    act(() => { result.current.cambiar('a'); result.current.salir() })
    act(() => { result.current.cambiar('ab'); result.current.salir() })
    expect(s.fn).toHaveBeenCalledTimes(1)
    await act(async () => { s.llamadas[0].resolver(true) })
    expect(s.llamadas.map((l) => l.texto)).toEqual(['a', 'ab'])
    await act(async () => { s.llamadas[1].resolver(true) })
    expect(result.current.estado).toBe('guardado')
  })
  it('volver atrás mientras viaja un guardado también se guarda', async () => {
    const s = servidorLento()
    const { result } = renderHook(() => useAutoguardado(s.fn, 'x'))
    act(() => { result.current.cambiar('xy'); result.current.salir() })
    act(() => { result.current.cambiar('x'); result.current.salir() })
    await act(async () => { s.llamadas[0].resolver(true) })
    expect(s.llamadas.map((l) => l.texto)).toEqual(['xy', 'x'])
    await act(async () => { s.llamadas[1].resolver(true) })
    expect(result.current.estado).toBe('guardado')
  })
})
