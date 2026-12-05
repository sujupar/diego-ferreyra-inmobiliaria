// @vitest-environment happy-dom
/**
 * Preguntas de zona y ambientes del formulario (landing de propietarios, 2026-12-04).
 * Son las que permiten saber el valor de una solicitud cuando entra: sin ellas no se envía.
 * Y sin el prop `propiedad`, el formulario de siempre NO las muestra.
 */
import { describe, it, expect, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('@/components/landing/PhoneField', () => ({
  PhoneField: (p: { value: string; onChange: (v: string) => void }) => (
    <input aria-label="WhatsApp" value={p.value} onChange={(e) => p.onChange(e.target.value)} />
  ),
}))
vi.mock('@/lib/integrations/whatsapp/phone', () => ({
  isWhatsappUsable: () => true,
  normalizeWhatsappPhone: () => '5491122334455',
}))
// El país por geo: que no salga a la red.
globalThis.fetch = vi.fn(() => Promise.resolve(new Response('{}', { status: 404 }))) as typeof fetch

import { FunnelLeadForm } from './FunnelLeadForm'
import { TASACION_PROPIETARIOS_CONTENT as P } from '@/lib/funnel/content'

function llenarContacto() {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Ana Pérez' } })
  fireEvent.change(screen.getByLabelText('WhatsApp'), { target: { value: '1122334455' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@gmail.com' } })
}

describe('FunnelLeadForm con preguntas de la propiedad', () => {
  it('no envía sin zona ni ambientes, y dice qué falta', async () => {
    const onSubmit = vi.fn(() => Promise.resolve())
    render(<FunnelLeadForm variant="tasacion" submitLabel="Enviar" propiedad={P.form} onSubmit={onSubmit} />)
    llenarContacto()
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Elegí dónde está la propiedad.')
    fireEvent.change(screen.getByLabelText(P.form.barrioLabel), { target: { value: 'Belgrano' } })
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Elegí cuántos ambientes tiene la propiedad.')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('con las dos respuestas envía zona y ambientes', async () => {
    const onSubmit = vi.fn(() => Promise.resolve())
    render(<FunnelLeadForm variant="tasacion" submitLabel="Enviar" propiedad={P.form} onSubmit={onSubmit} />)
    llenarContacto()
    fireEvent.change(screen.getByLabelText(P.form.barrioLabel), { target: { value: 'Belgrano' } })
    fireEvent.click(screen.getByLabelText('5 o más'))
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ neighborhood: 'Belgrano', ambientes: '5 o más' })
  })

  it('sin el prop, el formulario de siempre no muestra las preguntas', () => {
    render(<FunnelLeadForm variant="tasacion" submitLabel="Enviar" onSubmit={() => Promise.resolve()} />)
    expect(screen.queryByLabelText(P.form.barrioLabel)).toBeNull()
    expect(screen.queryByText(P.form.ambientesLabel)).toBeNull()
  })
})
