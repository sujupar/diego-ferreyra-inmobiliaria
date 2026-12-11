// @vitest-environment happy-dom
// La caja de comentario de la revisión (revision-flujo-whatsapp): autoguardado y estados.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CajaComentario } from './CajaComentario'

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
})
