import { describe, expect, it } from 'vitest'
import { puedeVerLlamadas, vistaDeMetricas } from './acceso-metricas'

describe('qué ve cada rol en Métricas (crm-llamadas-coordinacion)', () => {
  it('admin y dueño: todo; coordinación: solo llamadas; el resto: nada', () => {
    expect(vistaDeMetricas('admin')).toBe('completa')
    expect(vistaDeMetricas('dueno')).toBe('completa')
    expect(vistaDeMetricas('coordinador')).toBe('llamadas')
    for (const r of ['asesor', 'abogado', 'agent', 'viewer', 'inventado', '', null, undefined]) expect(vistaDeMetricas(r)).toBeNull()
  })
  it('la sección de llamadas: admin, dueño y coordinación', () => {
    expect(['admin', 'dueno', 'coordinador', 'asesor', 'abogado'].filter(puedeVerLlamadas)).toEqual(['admin', 'dueno', 'coordinador'])
  })
})
