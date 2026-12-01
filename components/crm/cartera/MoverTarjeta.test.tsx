// @vitest-environment happy-dom
// crm-mover-tarjetas (D3–D5): "Mover" en la tarjeta, la ventana de cada paso, lo que manda a
// la red (nunca `notes`), los pasos que llevan al proceso y quién ve los controles.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CarteraCRM } from './CarteraCRM'
import { datosPrueba, filaPrueba, PAULA, TOMAS } from './datos-prueba'
import type { DatosCartera } from '@/lib/supabase/cartera'

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}))
const toastes = vi.hoisted(() => ({ toast: vi.fn(), error: vi.fn(), warning: vi.fn() }))
vi.mock('sonner', () => ({ toast: Object.assign(toastes.toast, { error: toastes.error, warning: toastes.warning }) }))

const COMPLETO = {
  id: 'sol', origin: 'embudo', contact_id: 'c-sol', property_address: 'Yatay 540', property_type: 'departamento', property_type_other: null,
  neighborhood: 'Caballito', rooms: 3, covered_area: null, appraisal_id: null, assigned_to: null,
  contacts: { full_name: 'Marcela Ibáñez', phone: '11 5555 0142', email: 'marcela@example.com' },
}

type Pedido = { url: string; metodo: string; cuerpo: unknown }
const pedidos: Pedido[] = []
function red(o: { proceso?: Record<string, unknown>; advance?: { status: number; body: unknown } } = {}, datos?: DatosCartera) {
  pedidos.length = 0
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push({ url, metodo: init?.method ?? 'GET', cuerpo: init?.body ? JSON.parse(String(init.body)) : null })
    const r = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
    if (url.startsWith('/api/crm/cartera')) return r(200, datos)
    if (url === '/api/users/advisors') return r(200, { data: [{ id: TOMAS.id, full_name: TOMAS.nombre }] })
    if (url.endsWith('/advance')) return r(o.advance?.status ?? 200, o.advance?.body ?? { success: true })
    if (url === '/api/deals' && init?.method === 'POST') return r(201, { success: true })
    if (url.startsWith('/api/deals/')) return r(200, { data: { ...COMPLETO, ...o.proceso } })
    return r(404, { error: 'no' })
  }))
}
beforeEach(() => {
  window.history.replaceState(null, '', '/crm')
  vi.unstubAllGlobals()
  toastes.toast.mockReset()
})

const coord = (filas = [filaPrueba({ id: 'sol', nombre: 'Marcela Ibáñez' })]) =>
  datosPrueba({ vista: { tipo: 'coordinacion', persona: { id: PAULA.id, nombre: PAULA.nombre, rol: 'coordinador' }, mirando: false }, opcionesVerComo: null, filas })
const montar = (d: DatosCartera, rol = 'coordinador') => render(<CarteraCRM inicial={d} rol={rol} opcionesVerComo={null} avisoInicial={null} />)
const region = () => screen.getByRole('region', { name: 'Tablero de procesos por etapa' })
async function elegir(nombre: string, destino: string) {
  await userEvent.click(within(region()).getByRole('button', { name: `Mover a ${nombre}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: destino }))
}

describe('mover una tarjeta', () => {
  it('"Mover" ofrece solo los destinos posibles; coordinar manda el mismo cuerpo que el formulario', async () => {
    const d = coord()
    red({}, d)
    montar(d)
    await userEvent.click(within(region()).getByRole('button', { name: 'Mover a Marcela Ibáñez' }))
    expect((await screen.findAllByRole('menuitem')).map((x) => x.textContent)).toEqual(['Coordinada', 'Descartar'])
    await userEvent.click(screen.getByRole('menuitem', { name: 'Coordinada' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Pasar a Marcela Ibáñez a Coordinada' })
    await userEvent.type(await within(dialogo).findByLabelText('Día de la tasación'), '2026-12-03')
    await userEvent.selectOptions(within(dialogo).getByLabelText('Asesor'), TOMAS.id)
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Pasar a Coordinada' }))
    await waitFor(() => expect(pedidos.some((p) => p.url === '/api/deals' && p.metodo === 'POST')).toBe(true))
    const post = pedidos.find((p) => p.url === '/api/deals')!
    expect(post.cuerpo).toMatchObject({
      from_deal_id: 'sol', contact_name: 'Marcela Ibáñez', contact_email: 'marcela@example.com', property_address: 'Yatay 540',
      scheduled_date: '2026-12-03', assigned_to: TOMAS.id, property_type: 'departamento', neighborhood: 'Caballito', rooms: 3,
    })
    await waitFor(() => expect(toastes.toast).toHaveBeenCalledWith('Marcela Ibáñez pasó a Coordinada.'))
    await waitFor(() => expect(pedidos.some((p) => p.url.startsWith('/api/crm/cartera'))).toBe(true))
  })

  it('si faltan datos para coordinar, dice qué falta y lleva al formulario completo', async () => {
    const d = coord()
    red({ proceso: { rooms: null, contacts: { full_name: 'Marcela Ibáñez', phone: '11 5555 0142', email: '' } } }, d)
    montar(d)
    await elegir('Marcela Ibáñez', 'Coordinada')
    const dialogo = await screen.findByRole('dialog')
    expect(await within(dialogo).findByText('Falta el email.')).toBeInTheDocument()
    expect(within(dialogo).getByText('Faltan los ambientes.')).toBeInTheDocument()
    expect(within(dialogo).getByRole('link', { name: 'Completar y coordinar' })).toHaveAttribute('href', '/pipeline/new?deal=sol')
  })

  it('descartar pide el motivo y lo manda como nota (nunca como notes), con "desde"', async () => {
    const d = coord()
    red({}, d)
    montar(d)
    await elegir('Marcela Ibáñez', 'Descartar')
    const dialogo = await screen.findByRole('dialog', { name: 'Descartar a Marcela Ibáñez' })
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Descartar' }))
    expect(within(dialogo).getByText('Escribí el motivo')).toBeInTheDocument()
    expect(pedidos.some((p) => p.url.endsWith('/advance'))).toBe(false)
    await userEvent.type(within(dialogo).getByLabelText('Motivo'), 'Ya vendió')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Descartar' }))
    await waitFor(() => expect(pedidos.some((p) => p.url.endsWith('/advance'))).toBe(true))
    const cuerpo = pedidos.find((p) => p.url.endsWith('/advance'))!.cuerpo as Record<string, unknown>
    expect(cuerpo).toEqual({ stage: 'lost', desde: 'solicitud', nota: 'Descartado desde el tablero: Ya vendió' })
    await waitFor(() => expect(toastes.toast).toHaveBeenCalledWith('Marcela Ibáñez quedó descartado.', expect.objectContaining({ action: expect.objectContaining({ label: 'Deshacer' }) })))
  })

  it('"El proceso cambió" (409) se muestra y la ventana queda abierta', async () => {
    const d = coord([filaPrueba({ id: 'co', nombre: 'Ernesto Paz', etapa: 'coordinada', asesor: { ...TOMAS, activo: true } })])
    red({ advance: { status: 409, body: { error: 'El proceso cambió: actualizá el tablero.', code: 'YA_CAMBIO_DE_ETAPA' } } }, d)
    montar(d)
    await elegir('Ernesto Paz', 'No realizada')
    const dialogo = await screen.findByRole('dialog')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Marcar no realizada' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('El proceso cambió: actualizá el tablero.')
  })

  it('los pasos con formulario propio llevan al proceso sin llamar a nada', async () => {
    const d = datosPrueba({ filas: [filaPrueba({ id: 'co', nombre: 'Ernesto Paz', etapa: 'coordinada', asesor: { ...TOMAS, activo: true } })] })
    red({}, d)
    montar(d, 'dueno')
    await elegir('Ernesto Paz', 'Realizada')
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByRole('link', { name: 'Cargar los datos de la visita' })).toHaveAttribute('href', '/pipeline/co?visita=1')
    expect(pedidos.filter((p) => !p.url.startsWith('/api/crm'))).toEqual([])
  })

  it('entregar sin tasación lleva a crearla', async () => {
    const d = datosPrueba({ filas: [filaPrueba({ id: 're', nombre: 'Mirta Sosa', etapa: 'realizada', asesor: { ...TOMAS, activo: true } })] })
    red({ proceso: { id: 're', appraisal_id: null } }, d)
    montar(d, 'dueno')
    await elegir('Mirta Sosa', 'Entregada')
    expect(await screen.findByRole('link', { name: 'Crear la tasación' })).toHaveAttribute('href', '/appraisal/new?dealId=re')
  })

  it('mirando "Ver como" a otra persona no se ofrece mover', () => {
    const d = datosPrueba({
      vista: { tipo: 'asesor', persona: { id: TOMAS.id, nombre: TOMAS.nombre, rol: 'asesor' }, mirando: true },
      filas: [filaPrueba({ id: 'co', nombre: 'Ernesto Paz', etapa: 'coordinada', asesor: { ...TOMAS, activo: true } })],
    })
    red({}, d)
    montar(d, 'dueno')
    expect(screen.queryByRole('button', { name: /^Mover a/ })).toBeNull()
  })
})
