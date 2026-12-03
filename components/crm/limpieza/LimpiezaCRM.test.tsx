// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
const nav = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => nav }))
const t = vi.hoisted(() => ({ toast: vi.fn(), error: vi.fn() }))
vi.mock('sonner', () => ({ toast: Object.assign(t.toast, { error: t.error }) }))
import { LimpiezaCRM } from './LimpiezaCRM'
import type { FilaLimpieza } from '@/lib/crm/limpieza'

const fila = (o: Partial<FilaLimpieza>): FilaLimpieza => ({
  id: 'a', contactoId: 'c', grupo: 'ghl', nombre: 'Ana', direccion: 'Yatay 1', etapa: 'seguimiento', dias: 90, ultimoContacto: null,
  asesor: null, sinAsesor: true, dudoso: null, destino: null, stage: 'followup', cambio: null, dia: null, ...o,
})
const datos = {
  filas: [
    fila({}), fila({ id: 'b', nombre: 'Beto', dudoso: 'Tiene una tasación hecha: mirar antes' }), fila({ id: 'd', nombre: 'Dora', etapa: 'coordinada' }),
    fila({ id: 'k', grupo: 'copia', nombre: 'Coca', etapa: 'solicitud', destino: { id: 'z', stage: 'captured', etapa: 'captada', direccion: 'Mitre 2', asesor: 'Lucas', masAvanzado: true } }),
    fila({ id: 'f', grupo: 'frenado', nombre: 'Fede', etapa: 'entregada' }),
  ],
  tandas: [],
}
let pedidos: { url: string; cuerpo: Record<string, unknown> }[]
let respuesta: { status: number; body: unknown }
beforeEach(() => {
  pedidos = []
  respuesta = { status: 200, body: { lote: 'L1', hechos: 2, omitidos: 0 } }
  t.toast.mockReset(); t.error.mockReset(); nav.refresh.mockReset()
  vi.stubGlobal('fetch', vi.fn(async (url: string, i?: RequestInit) => {
    if (url === '/api/users/advisors') return new Response(JSON.stringify({ data: [{ id: 'u1', full_name: 'Lucas' }] }))
    pedidos.push({ url, cuerpo: JSON.parse(String(i?.body)) })
    return new Response(JSON.stringify(respuesta.body), { status: respuesta.status })
  }))
})
const clic = (n: string | RegExp) => userEvent.click(screen.getByRole('button', { name: n }))

describe('Limpieza', () => {
  it('elegir todos deja afuera al dudoso; descartar manda motivo y ofrece deshacer', async () => {
    render(<LimpiezaCRM datos={datos} />)
    await clic('Elegir los 2')
    expect(screen.getByLabelText('Elegir Beto')).not.toBeChecked()
    await clic('Descartar')
    const v = within(screen.getByRole('dialog', { name: 'Descartar 2 procesos' }))
    await userEvent.click(v.getByRole('button', { name: 'Descartar 2' }))
    await waitFor(() => expect(pedidos).toHaveLength(1))
    expect(pedidos[0].cuerpo).toEqual({ accion: 'descartar', ids: ['a', 'd'], motivo: 'Importado de GHL, nunca se trabajó acá' })
    await waitFor(() => expect(nav.refresh).toHaveBeenCalled())
    const opciones = t.toast.mock.calls[0][1] as { action: { onClick: () => void } }
    opciones.action.onClick()
    await waitFor(() => expect(pedidos[1]).toEqual({ url: '/api/crm/limpieza/deshacer', cuerpo: { lote: 'L1' } }))
  })
  it('cambiar de filtro o de grupo vacía la selección', async () => {
    render(<LimpiezaCRM datos={datos} />)
    await userEvent.click(screen.getByLabelText('Elegir Beto'))
    expect(screen.getByRole('status')).toHaveTextContent('1 elegido')
    await clic(/Coordinada 1/)
    expect(screen.queryByRole('status')).toBeNull()
    await clic('Elegir los 1')
    await clic(/Copias/)
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getByRole('link', { name: /Captada · Mitre 2 · Lucas/ })).toHaveAttribute('href', '/pipeline/z')
  })
  it('asignar pide asesor; un error deja la ventana y la selección', async () => {
    respuesta = { status: 500, body: { error: 'No se pudo aplicar.' } }
    render(<LimpiezaCRM datos={datos} />)
    await clic(/Frenados/)
    await clic('Elegir los 1')
    await clic('Asignar asesor')
    const v = within(screen.getByRole('dialog'))
    expect(v.getByRole('button', { name: 'Asignar 1' })).toBeDisabled()
    await userEvent.click(await v.findByLabelText('Lucas'))
    await userEvent.click(v.getByRole('button', { name: 'Asignar 1' }))
    await waitFor(() => expect(t.error).toHaveBeenCalledWith('No se pudo aplicar.'))
    expect(pedidos[0].cuerpo).toEqual({ accion: 'asignar', ids: ['f'], asesorId: 'u1', conTarea: true })
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
  it('sin datos ofrece reintentar', async () => {
    render(<LimpiezaCRM datos={null} />)
    await clic('Reintentar')
    expect(nav.refresh).toHaveBeenCalled()
  })
})
