// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render as renderCrudo, screen, waitFor } from '@testing-library/react'
import { TooltipProvider } from '@/components/ui/tooltip'
import userEvent from '@testing-library/user-event'
import { LlamadasCoordinacion } from './LlamadasCoordinacion'

// En la app el layout pone el TooltipProvider (lo usa el ícono de "de dónde sale").
const render = (ui: React.ReactElement) => renderCrudo(<TooltipProvider>{ui}</TooltipProvider>)
const pedidos: string[] = []
function red(respuestas: Array<{ status: number; body: unknown }>) {
  pedidos.length = 0
  let i = 0
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    pedidos.push(url)
    const r = respuestas[Math.min(i++, respuestas.length - 1)]
    return new Response(JSON.stringify(r.body), { status: r.status })
  }))
}
beforeEach(() => vi.unstubAllGlobals())

describe('Métricas de la coordinación', () => {
  it('muestra solo la sección de llamadas de este mes, sin número de franja', async () => {
    red([{ status: 200, body: { llamadas: { ok: true, antesDeLaMedicion: true, medicionRecortada: false, datos: null } } }])
    render(<LlamadasCoordinacion />)
    expect(await screen.findByRole('heading', { name: /Llamadas a las solicitudes/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Llamadas a las solicitudes/ }).textContent?.startsWith('5')).toBe(false)
    expect(pedidos[0]).toMatch(/^\/api\/metrics\/llamadas\?desde=\d{4}-\d{2}-01&hasta=\d{4}-\d{2}-\d{2}$/)
    expect(screen.queryByText(/Comparar con/)).toBeNull()
  })
  it('si la ruta falla dice por qué y "Reintentar" vuelve a pedir', async () => {
    red([{ status: 500, body: { error: 'Error interno' } }, { status: 200, body: { llamadas: { ok: false } } }])
    render(<LlamadasCoordinacion />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno')
    await userEvent.click(screen.getByRole('button', { name: /Reintentar/ }))
    await waitFor(() => expect(pedidos).toHaveLength(2))
    expect(await screen.findByText('No se pudo cargar')).toBeInTheDocument()
  })
})
