// @vitest-environment happy-dom
// crm-en-que-llamada-va (D3–D4): columna "Llamadas" de la lista, renglón de la tarjeta y aviso.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import { CabeceraFilas, FilaProceso } from './FilaProceso'
import { CarteraCRM } from './CarteraCRM'
import { AHORA_PRUEBA as AHORA, datosPrueba, filaPrueba, PAULA } from './datos-prueba'
import type { FilaComun } from '@/lib/crm/cartera'

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}))
beforeEach(() => window.history.replaceState(null, '', '/crm'))

const base = { llamadas: 0, sinAtender: 0, whatsapp: false, ultimoResultado: null, anteriorAlRegistro: false } as const
function fila(f: FilaComun, conAsesor = true) {
  return render(
    <ul className="@container/lista">
      <li>
        <FilaProceso fila={f} modo="cartera" conAsesor={conAsesor} conTasacion={false} volver="/crm" ahora={AHORA} />
      </li>
    </ul>,
  )
}
const celda = () => document.querySelector('[data-llamadas]')

describe('columna Llamadas', () => {
  it('cabecera: entre próximo paso y último contacto, solo con columna Asesor', () => {
    const { container, rerender } = render(<CabeceraFilas modo="cartera" conAsesor cerrados={false} />)
    expect(container).toHaveTextContent('Persona y propiedadEtapaPróximo pasoLlamadasÚltimo contactoAsesorEntró')
    rerender(<CabeceraFilas modo="cartera" conAsesor={false} cerrados={false} />)
    expect(container).not.toHaveTextContent('Llamadas')
    rerender(<CabeceraFilas modo="contactos" conAsesor cerrados={false} />)
    expect(container).not.toHaveTextContent('Llamadas')
  })

  it('dos sin atender: "2 de 3" con dos puntos y el texto largo al pasar el mouse', () => {
    fila(filaPrueba({ llamadas: { ...base, llamadas: 2, sinAtender: 2, ultimoResultado: 'no_atendio' } }))
    expect(celda()).toHaveTextContent('2 de 3')
    expect(celda()).toHaveAttribute('title', '2 de 3 llamadas sin atender')
    expect(document.querySelector('[data-puntos-llamadas]')).toHaveAttribute('data-puntos-llamadas', '2')
  })

  it('WhatsApp: el punto de WhatsApp lleno', () => {
    fila(filaPrueba({ llamadas: { ...base, llamadas: 3, sinAtender: 3, whatsapp: true } }))
    expect(celda()).toHaveTextContent('WhatsApp')
    expect(document.querySelector('[data-puntos-whatsapp]')).not.toBeNull()
  })

  it('número equivocado se dice tal cual, no "Atendió"', () => {
    fila(filaPrueba({ llamadas: { ...base, llamadas: 1, ultimoResultado: 'numero_equivocado' } }))
    expect(celda()).toHaveTextContent('Número equivocado')
  })

  it('error → "No se pudo cargar", nunca "Sin llamar"', () => {
    fila(filaPrueba({ llamadas: 'error' }))
    const link = screen.getByRole('link')
    expect(link).toHaveTextContent('No se pudo cargar')
    expect(link).not.toHaveTextContent('Sin llamar')
  })

  it('fuera de Solicitud: "—", y en la tarjeta del celular no ocupa renglón', () => {
    fila(filaPrueba({ etapa: 'coordinada' }))
    expect(celda()).toBeNull()
    const rotulo = [...document.querySelectorAll('.w-\\[6\\.25rem\\]')].find((e) => e.textContent === 'Llamadas')!
    expect(rotulo.parentElement).toHaveClass('hidden', '@min-[44rem]/lista:flex')
  })
})

describe('tablero y aviso', () => {
  const coord = (filas: ReturnType<typeof filaPrueba>[], llamadas: 'ok' | 'error' = 'ok') =>
    datosPrueba({
      vista: { tipo: 'coordinacion', persona: { id: PAULA.id, nombre: PAULA.nombre, rol: 'coordinador' }, mirando: false },
      opcionesVerComo: null,
      filas,
      fuentes: { ultimoContacto: 'ok', tareas: 'ok', llamadas },
    })
  const montar = (d: ReturnType<typeof coord>) => render(<CarteraCRM inicial={d} rol="coordinador" opcionesVerComo={null} avisoInicial={null} />)

  it('la tarjeta de una Solicitud dice en qué llamada va', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    montar(coord([filaPrueba({ nombre: 'Rubén', llamadas: { ...base, llamadas: 1, sinAtender: 1, ultimoResultado: 'no_atendio' } })]))
    const region = screen.getByRole('region', { name: 'Tablero de procesos por etapa' })
    expect(within(region).getByText('1 de 3 llamadas sin atender')).toBeInTheDocument()
  })

  it('si fallaron las llamadas, aviso con "Reintentar"', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    window.history.replaceState(null, '', '/crm?modo=lista')
    montar(coord([filaPrueba({ llamadas: 'error' })], 'error'))
    const aviso = screen.getAllByRole('alert').find((a) => a.textContent?.includes('No se pudieron cargar las llamadas'))
    expect(aviso).toBeDefined()
    expect(within(aviso!).getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })
})
