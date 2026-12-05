// @vitest-environment happy-dom
// crm-tablero-tarjetas (D3): el CRM abre en el tablero; columnas por vista, tarjetas, "Ver N
// más", trabados plegados, números de arriba, "Tablero / Lista" y lo que queda fuera.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CarteraCRM } from './CarteraCRM'
import { ar, datosPrueba, filaPrueba, PAULA, pasoPrueba, TOMAS } from './datos-prueba'
import type { DatosCartera } from '@/lib/supabase/cartera'

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}))

const irA = (b: string) => window.history.replaceState(null, '', `/crm${b ? `?${b}` : ''}`)
const direccion = () => new URLSearchParams(window.location.search)
beforeEach(() => {
  irA('')
  vi.unstubAllGlobals()
})
const montar = (datos: DatosCartera, rol = 'dueno') =>
  render(<CarteraCRM inicial={datos} rol={rol} opcionesVerComo={null} avisoInicial={null} />)
const columnas = (c: HTMLElement) => [...c.querySelectorAll('[data-tablero] [role="region"] [data-columna]')].map((x) => x.getAttribute('data-columna'))

describe('el tablero', () => {
  it('abre por defecto: seis columnas del dueño, sin barra ni filtro de etapa, con "Tablero" elegido', () => {
    const { container } = montar(datosPrueba({ filas: [filaPrueba({ nombre: 'Marcela Ibáñez' })] }))
    expect(columnas(container)).toEqual(['solicitud', 'coordinada', 'no_realizada', 'realizada', 'entregada', 'seguimiento'])
    expect(screen.getByRole('button', { name: 'Tablero' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByLabelText('Etapa')).toBeNull()
    expect(container.querySelector('[data-numeros]')).not.toBeNull()
    expect(screen.queryByRole('region', { name: 'Lo que está trabado' })).toBeNull()
    const region = screen.getByRole('region', { name: 'Tablero de procesos por etapa' })
    expect(region).toHaveAttribute('tabindex', '0')
  })

  it('la coordinación ve sus tres columnas', () => {
    const { container } = montar(
      datosPrueba({ vista: { tipo: 'coordinacion', persona: { id: PAULA.id, nombre: PAULA.nombre, rol: 'coordinador' }, mirando: false }, opcionesVerComo: null, filas: [filaPrueba()] }),
      'coordinador',
    )
    expect(columnas(container)).toEqual(['solicitud', 'coordinada', 'no_realizada'])
  })

  it('la tarjeta: nombre, propiedad, próximo paso vencido con texto, cuándo entró, y abre la ficha', () => {
    montar(datosPrueba({ filas: [filaPrueba({ id: 'r', nombre: 'Rubén Castiglione', creadoEn: ar('2026-12-02', '09:05'), proximo: pasoPrueba('2026-12-02', '08:40') })] }))
    const region = screen.getByRole('region', { name: 'Tablero de procesos por etapa' })
    const enlace = within(region).getByRole('link', { name: /Rubén Castiglione/ })
    expect(enlace.getAttribute('href')).toMatch(/^\/contacts\//)
    // El enlace es el nombre (cubre la tarjeta) y su descripción es el próximo paso.
    expect(document.getElementById(enlace.getAttribute('aria-describedby')!)).toHaveTextContent(/Vencida hace 2 h/)
    const tarjeta = enlace.closest('[data-tarjeta]') as HTMLElement
    expect(within(tarjeta).getAllByRole('link')).toHaveLength(1)
    expect(tarjeta).toHaveTextContent('Llamada 2')
    expect(tarjeta).toHaveTextContent(/Vencida hace 2 h/)
    expect(tarjeta).toHaveTextContent('Entró hoy 9:05')
    expect(tarjeta.querySelector('[data-estado="vencida"]')).not.toBeNull()
  })

  it('la tarjeta de una solicitud muestra la etiqueta del video de bienvenida', () => {
    montar(datosPrueba({ filas: [
      filaPrueba({ id: 'g', nombre: 'Gabriel Ruiz', video: { texto: 'No abrió el video', estado: 'no_abrio' } }),
      filaPrueba({ id: 'v', nombre: 'Vera Paz', video: { texto: '▶ Vio 40 %', estado: 'vio' } }),
      filaPrueba({ id: 's', nombre: 'Sin Video' }),
    ] }))
    const region = screen.getByRole('region', { name: 'Tablero de procesos por etapa' })
    const tarjeta = (n: string) => within(region).getByRole('link', { name: new RegExp(n) }).closest('[data-tarjeta]') as HTMLElement
    expect(tarjeta('Gabriel Ruiz').querySelector('[data-video-bienvenida="no_abrio"]')).toHaveTextContent('No abrió el video')
    expect(tarjeta('Vera Paz').querySelector('[data-video-bienvenida="vio"]')).toHaveTextContent('▶ Vio 40 %')
    expect(tarjeta('Sin Video').querySelector('[data-video-bienvenida]')).toBeNull()
  })

  it('20 por vez con "Ver N más"; los trabados plegados al pie se despliegan', async () => {
    // Las 23 con un contacto reciente; el trabado sin nada desde antes del registro (26/11), mirado el 28/12.
    const muchas = Array.from({ length: 23 }, (_, i) => filaPrueba({ etapa: 'seguimiento', nombre: `Seg ${i}`, creadoEn: ar('2026-11-20', '10:00'), ultimoContacto: { at: ar('2026-12-20', '10:00'), que: 'llamada', resultado: null } }))
    const trabado = filaPrueba({ etapa: 'seguimiento', nombre: 'Viejo Trabado', creadoEn: ar('2026-08-01', '10:00'), ultimoContacto: null, anteriorAlRegistro: true })
    montar(datosPrueba({ filas: [...muchas, trabado], generadoEn: '2026-12-28T15:00:00Z' }))
    const region = screen.getByRole('region', { name: 'Tablero de procesos por etapa' })
    const seg = region.querySelector('[data-columna="seguimiento"]') as HTMLElement
    expect(within(seg).getByRole('heading', { name: /Seguimiento\s*24/ })).toBeInTheDocument()
    expect(within(seg).getAllByRole('link')).toHaveLength(20)
    await userEvent.click(within(seg).getByRole('button', { name: /Ver 3 más/ }))
    expect(within(seg).getAllByRole('link')).toHaveLength(23)
    expect(within(seg).queryByText('Viejo Trabado')).toBeNull()
    await userEvent.click(within(seg).getByRole('button', { name: /Trabados \+30 días/ }))
    expect(within(seg).getByText('Viejo Trabado')).toBeInTheDocument()
  })

  it('"Lista" pasa a la lista y queda en la dirección; "Tablero" vuelve y saca la etapa', async () => {
    montar(datosPrueba({ filas: [filaPrueba()] }))
    await userEvent.click(screen.getByRole('button', { name: 'Lista' }))
    await waitFor(() => expect(direccion().get('modo')).toBe('lista'))
    expect(screen.getByLabelText('Etapa')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Tablero de procesos por etapa' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Tablero' }))
    await waitFor(() => expect(direccion().get('modo')).toBeNull())
  })

  it('con una etapa en la dirección muestra la Lista', () => {
    irA('etapa=comprador')
    montar(datosPrueba({ filas: [filaPrueba({ etapa: 'comprador', nombre: 'Compra Uno' })] }))
    expect(screen.queryByRole('region', { name: 'Tablero de procesos por etapa' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Lista' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('el pie avisa lo que solo está en la Lista y lleva ahí', async () => {
    montar(datosPrueba({ filas: [filaPrueba(), filaPrueba({ etapa: 'comprador' }), filaPrueba({ etapa: 'clase_gratuita' })] }))
    await userEvent.click(screen.getByRole('button', { name: 'Comprador 1' }))
    await waitFor(() => expect(direccion().get('etapa')).toBe('comprador'))
    expect(direccion().get('modo')).toBe('lista')
  })

  it('un número que filtra lleva a la Lista con ese filtro; con el último contacto en error dice "No se pudo contar"', async () => {
    montar(datosPrueba({ filas: [filaPrueba({ ultimoContacto: null }), filaPrueba({ etapa: 'realizada', asesor: null })] }))
    const numeros = document.querySelector('[data-numeros]') as HTMLElement
    await userEvent.click(within(numeros).getByRole('button', { name: /Sin primer contacto: 1/ }))
    await waitFor(() => expect(direccion().get('trabado')).toBe('sin-contacto'))
    expect(direccion().get('modo')).toBe('lista')
  })

  it('número en error', () => {
    montar(datosPrueba({ fuentes: { ultimoContacto: 'error', tareas: 'ok', llamadas: 'ok' }, filas: [filaPrueba({ ultimoContacto: 'error' })] }))
    const n = document.querySelector('[data-numero="sin-contacto"]') as HTMLElement
    expect(n).toHaveTextContent('No se pudo contar')
    expect(within(n).getByRole('button', { name: /Reintentar/ })).toBeInTheDocument()
    expect(document.querySelector('[data-numero="sin-asesor"]')).toHaveTextContent('0')
  })

  it('en el celular: un botón por etapa con su número; tocar otra muestra esa columna', async () => {
    montar(datosPrueba({ filas: [filaPrueba({ nombre: 'Sol Uno' }), filaPrueba({ etapa: 'coordinada', nombre: 'Coord Uno', asesor: { ...TOMAS, activo: true } })] }))
    const grupo = screen.getByRole('group', { name: 'Etapas' })
    expect(within(grupo).getByRole('button', { name: /Solicitud\s*1/ })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(within(grupo).getByRole('button', { name: /Coordinada\s*1/ }))
    expect(within(grupo).getByRole('button', { name: /Coordinada\s*1/ })).toHaveAttribute('aria-pressed', 'true')
    const movil = grupo.parentElement as HTMLElement
    expect(within(movil).getByText('Coord Uno')).toBeInTheDocument()
    expect(within(movil).queryByText('Sol Uno')).toBeNull()
  })
})
