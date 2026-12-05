import { describe, it, expect } from 'vitest'
import { avisosQueSeOmiten, direccionesCompatibles, elegirProcesoAbierto, notaDeReenvio, type ProcesoCandidato } from './proceso-abierto'

const p = (id: string, stage: string, extra: Partial<ProcesoCandidato> = {}): ProcesoCandidato => ({
  id, stage, origin: 'embudo', property_address: 'Solicitud de tasación — Ana', created_at: '2026-11-01T10:00:00Z', ...extra,
})

describe('elegirProcesoAbierto', () => {
  it('sin procesos abiertos, ninguno', () => {
    expect(elegirProcesoAbierto([p('a', 'lost'), p('b', 'captured')], null)).toBeNull()
  })
  it('elige el más avanzado', () => {
    expect(elegirProcesoAbierto([p('a', 'request'), p('b', 'visited'), p('c', 'scheduled')], null)?.id).toBe('b')
  })
  it('a igual etapa, el más viejo', () => {
    const r = elegirProcesoAbierto([p('a', 'request', { created_at: '2026-11-05T00:00:00Z' }), p('b', 'request', { created_at: '2026-11-01T00:00:00Z' })], null)
    expect(r?.id).toBe('b')
  })
  it('no toma procesos de clase gratuita ni de comprador', () => {
    expect(elegirProcesoAbierto([p('a', 'request', { origin: 'clase_gratuita' }), p('b', 'followup', { origin: 'comprador' })], null)).toBeNull()
  })
  it('acepta cualquier otro origen (referido, manual): es la misma persona y la misma propiedad', () => {
    expect(elegirProcesoAbierto([p('a', 'scheduled', { origin: 'referido' })], null)?.id).toBe('a')
    expect(elegirProcesoAbierto([p('a', 'scheduled', { origin: null })], null)?.id).toBe('a')
  })
  it('con otra dirección real, no lo toma', () => {
    expect(elegirProcesoAbierto([p('a', 'scheduled', { property_address: 'Cabildo 2000' })], 'Olleros 1500')).toBeNull()
    expect(elegirProcesoAbierto([p('a', 'scheduled', { property_address: 'Av. Cabildo 2000, CABA' })], 'cabildo 2000')?.id).toBe('a')
  })
})

describe('direccionesCompatibles', () => {
  it('la dirección de relleno no distingue nada', () => {
    expect(direccionesCompatibles('Solicitud de tasación — Ana', 'Olleros 1500')).toBe(true)
    expect(direccionesCompatibles('Olleros 1500', null)).toBe(true)
  })
  it('misma calle con otra altura es otra propiedad', () => {
    expect(direccionesCompatibles('Cabildo 200', 'Av. Cabildo 2000')).toBe(false)
    expect(direccionesCompatibles('Libertad 1000', 'Libertad 100')).toBe(false)
    expect(direccionesCompatibles('Cabildo 2000 4B', 'Cabildo 2000 4°B')).toBe(true)
  })
  it('ignora tildes, mayúsculas y signos', () => {
    expect(direccionesCompatibles('Güemes 3.200', 'guemes 3200')).toBe(true)
  })
})

describe('avisosQueSeOmiten', () => {
  it('en Solicitud se mantiene el WhatsApp prometido', () => {
    expect(avisosQueSeOmiten('request')).toEqual(['notify', 'coordinator_task'])
  })
  it('con el proceso avanzado tampoco sale el saludo', () => {
    expect(avisosQueSeOmiten('visited')).toEqual(['notify', 'coordinator_task', 'whatsapp'])
  })
  it('nunca omite la conversión a Meta', () => {
    for (const e of ['request', 'scheduled', 'followup']) expect(avisosQueSeOmiten(e)).not.toContain('capi')
  })
})

describe('notaDeReenvio', () => {
  it('lleva fecha y hora de Buenos Aires, ubicación y mensaje', () => {
    const n = notaDeReenvio(new Date('2026-12-04T18:30:00Z'), { ubicacion: 'Palermo', mensaje: 'Sigo esperando' })
    expect(n).toBe('Volvió a completar el formulario de tasación el 04/12/2026 15:30.\nUbicación que dejó: Palermo\nMensaje: Sigo esperando')
  })
  it('no pasa de 2000 caracteres', () => {
    expect(notaDeReenvio(new Date(), { mensaje: 'x'.repeat(5000) }).length).toBe(2000)
  })
})
