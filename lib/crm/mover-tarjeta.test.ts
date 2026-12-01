import { describe, expect, it } from 'vitest'
import { coordinarEnVentana, destinos, faltaParaCoordinar, movimiento, type ProcesoParaMover } from './mover-tarjeta'

const proceso = (o: Partial<ProcesoParaMover> = {}): ProcesoParaMover => ({
  origin: 'embudo', contact_id: 'c1', property_address: 'Yatay 540', property_type: 'departamento', property_type_other: null,
  neighborhood: 'Caballito', rooms: 3, contacts: { full_name: 'Marcela Ibáñez', phone: '11 5555 0142', email: 'marcela@example.com' }, ...o,
})

describe('movimiento', () => {
  it('los pasos de la ventana, los que llevan al proceso y los que no se hacen', () => {
    expect(movimiento('solicitud', 'coordinada')).toBe('coordinar')
    expect(movimiento('coordinada', 'no_realizada')).toBe('no_realizada')
    expect(movimiento('realizada', 'entregada')).toBe('entregar')
    expect(movimiento('coordinada', 'realizada')).toBe('visita')
    expect(movimiento('no_realizada', 'coordinada')).toBe('reagendar')
    expect(movimiento('entregada', 'seguimiento')).toBe('seguimiento')
    expect(movimiento('seguimiento', 'descartar')).toBe('descartar')
    expect(movimiento('entregada', 'solicitud')).toBeNull()
    expect(movimiento('solicitud', 'realizada')).toBeNull()
    expect(movimiento('coordinada', 'coordinada')).toBeNull()
  })
  it('destinos: solo los que son columna de la vista, más descartar', () => {
    expect(destinos('solicitud', ['solicitud', 'coordinada', 'no_realizada'])).toEqual(['coordinada', 'descartar'])
    expect(destinos('coordinada', ['solicitud', 'coordinada', 'no_realizada'])).toEqual(['no_realizada', 'descartar'])
    expect(destinos('coordinada', ['solicitud', 'coordinada', 'no_realizada', 'realizada'])).toEqual(['no_realizada', 'realizada', 'descartar'])
    expect(destinos('seguimiento', ['seguimiento'])).toEqual(['descartar'])
  })
})

describe('faltaParaCoordinar', () => {
  it('completo: nada', () => {
    expect(faltaParaCoordinar(proceso())).toEqual([])
    expect(coordinarEnVentana(proceso())).toBe(true)
  })
  it('las mismas reglas que la ruta de coordinar', () => {
    expect(faltaParaCoordinar(proceso({ contacts: { full_name: 'Marcela', phone: '123', email: 'x' } }))).toEqual([
      'El teléfono tiene que tener al menos 10 dígitos (código de área y número).',
      'El email no parece válido.',
    ])
    expect(faltaParaCoordinar(proceso({ property_type: 'otro', property_type_other: ' ', neighborhood: '', rooms: null }))).toEqual([
      'Falta qué tipo de propiedad es.', 'Falta el barrio.', 'Faltan los ambientes.',
    ])
    expect(faltaParaCoordinar(proceso({ property_address: '' }))).toContain('Falta la dirección de la propiedad.')
  })
  it('clase gratuita o sin persona: al formulario', () => {
    expect(coordinarEnVentana(proceso({ origin: 'clase_gratuita' }))).toBe(false)
    expect(coordinarEnVentana(proceso({ contact_id: null, contacts: null }))).toBe(false)
  })
})
