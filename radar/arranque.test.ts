import { describe, expect, it } from 'vitest'
import { despiertaDesdeSystemstate, motivoParaNoArrancar } from './arranque'

describe('despiertaDesdeSystemstate', () => {
  it('despierta de verdad = tiene pantalla (Graphics)', () => {
    expect(despiertaDesdeSystemstate('Current System Capabilities are: CPU Graphics Audio Network \nCurrent Power State: 4')).toBe(true)
  })
  it('despertar a medias (DarkWake) = sin Graphics', () => {
    expect(despiertaDesdeSystemstate('Current System Capabilities are: CPU Network \nCurrent Power State: 4')).toBe(false)
  })
  it('si no se puede leer, se intenta igual (no frena por una duda)', () => {
    expect(despiertaDesdeSystemstate('')).toBe(true)
    expect(despiertaDesdeSystemstate('salida rara')).toBe(true)
  })
})

describe('motivoParaNoArrancar', () => {
  it('arranca si está despierta y con internet', () => {
    expect(motivoParaNoArrancar({ despierta: true, hayRed: true })).toBeNull()
  })
  it('no arranca en un despertar a medias', () => {
    expect(motivoParaNoArrancar({ despierta: false, hayRed: true })).toMatch(/dormida/)
  })
  it('no arranca sin internet', () => {
    expect(motivoParaNoArrancar({ despierta: true, hayRed: false })).toMatch(/internet/)
  })
})
