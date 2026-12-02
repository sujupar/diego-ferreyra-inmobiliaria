import { describe, expect, it } from 'vitest'
import { creciendo, textoCuentas } from './vista'
import type { OlaVista } from './tipos'

const ola = (p: Partial<OlaVista> = {}): OlaVista => ({
  id: 'a', tipo: 'tema', titulo: 't', resumen: '', preguntas_gente: '', adaptacion_diego: '',
  cuentas: 5, primera_vez: '2026-11-24T15:00:00Z', ultima_vez: '2026-11-30T15:00:00Z',
  cuentas_ultimos_3_dias: 2, ejemplos: [], reels: [], ...p,
})

describe('creciendo', () => {
  it('es true con 2 cuentas nuevas en 3 días', () => expect(creciendo(ola({ cuentas_ultimos_3_dias: 2 }))).toBe(true))
  it('es false con 1', () => expect(creciendo(ola({ cuentas_ultimos_3_dias: 1 }))).toBe(false))
})

describe('textoCuentas', () => {
  it('plural', () => expect(textoCuentas(ola())).toBe('5 cuentas · desde el 24 nov'))
  it('singular', () => expect(textoCuentas(ola({ cuentas: 1 }))).toBe('1 cuenta · desde el 24 nov'))
  it('usa el día de Buenos Aires, no el de UTC', () => {
    // 01:00 UTC del 25 = 22:00 del 24 en Argentina
    expect(textoCuentas(ola({ primera_vez: '2026-11-25T01:00:00Z' }))).toBe('5 cuentas · desde el 24 nov')
  })
  it('fecha inválida: omite la parte de la fecha', () => {
    expect(textoCuentas(ola({ primera_vez: 'x' }))).toBe('5 cuentas')
  })
})
