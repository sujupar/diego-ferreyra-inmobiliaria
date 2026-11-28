import { describe, expect, it } from 'vitest'
import { formatoMultiplicador } from './multiplicador'

describe('formatoMultiplicador', () => {
  it('usa coma es-AR', () => expect(formatoMultiplicador(145.1)).toBe('×145,1'))
  it('enteros sin decimal', () => expect(formatoMultiplicador(3)).toBe('×3'))
})
