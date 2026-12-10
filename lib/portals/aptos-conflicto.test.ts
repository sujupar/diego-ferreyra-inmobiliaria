import { describe, it, expect } from 'vitest'
import { aptosEnConflicto } from './aptos-conflicto'

const conflicto = { apto_en_conflicto: { apto_credito: { mercadolibre: 'Sí', argenprop: 'No' } } }

describe('aptosEnConflicto', () => {
  it('muestra el conflicto mientras la ficha dice Sin definir', () => {
    expect(aptosEnConflicto([{ metadata: conflicto }, { metadata: {} }], { apto_credito: null }))
      .toEqual([{ campo: 'apto_credito', mercadolibre: 'Sí', argenprop: 'No' }])
  })
  it('en cuanto la ficha tiene valor, desaparece', () => {
    expect(aptosEnConflicto([{ metadata: conflicto }], { apto_credito: false })).toEqual([])
  })
  it('sin anotación o mal formada: nada', () => {
    expect(aptosEnConflicto([{ metadata: null }, { metadata: { apto_en_conflicto: { apto_credito: { mercadolibre: 1 } } } }], {})).toEqual([])
  })
})
