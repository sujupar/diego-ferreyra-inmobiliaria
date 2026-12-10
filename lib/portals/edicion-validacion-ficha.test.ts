import { describe, it, expect } from 'vitest'
import { cambiosDeFicha } from './edicion-validacion'
import { IDS_ML_DE_FICHA, IDS_AP_DE_FICHA } from './datos-de-ficha'

describe('cambiosDeFicha', () => {
  it('sin datos de la ficha: null (expensas y lo demás siguen editables)', () => {
    expect(cambiosDeFicha({ valores: { MAINTENANCE_FEE: { value_name: '100' }, FLOORS: null } }, IDS_ML_DE_FICHA)).toBeNull()
  })
  it('título y descripción se frenan', () => {
    expect(cambiosDeFicha({ titulo: 'X', descripcion: 'Y', valores: {} }, IDS_ML_DE_FICHA))
      .toBe('el título, la descripción: se edita en "Modificar ficha" y se actualiza solo en los dos portales.')
  })
  it('características y aptos se frenan, con la etiqueta si la hay', () => {
    const m = cambiosDeFicha({ valores: { ROOMS: { value_name: '3' }, APTO_CREDITO: { value_id: '1' } } },
      new Set([...IDS_ML_DE_FICHA, ...IDS_AP_DE_FICHA]), { ROOMS: 'Ambientes' })
    expect(m).toContain('Ambientes')
    expect(m).toContain('APTO_CREDITO')
  })
})
