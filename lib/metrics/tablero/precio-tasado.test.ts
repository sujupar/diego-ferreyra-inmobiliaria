import { describe, it, expect } from 'vitest'
import { lunesDe, precioTasadoPorSemana } from './precio-tasado'

const R = { desde: '2026-11-01', hasta: '2026-11-30' }

describe('lunesDe', () => {
  it('lleva cualquier día a su lunes', () => {
    expect(lunesDe('2026-11-30')).toBe('2026-11-30') // lunes
    expect(lunesDe('2026-12-06')).toBe('2026-11-30') // domingo
    expect(lunesDe('2026-12-02')).toBe('2026-11-30')
  })
})

describe('precioTasadoPorSemana', () => {
  it('promedia por semana, la más nueva primero', () => {
    const r = precioTasadoPorSemana([
      { creada: '2026-11-10T15:00:00Z', valor: 100_000, moneda: 'USD' },
      { creada: '2026-11-12T15:00:00Z', valor: 200_000, moneda: 'USD' },
      { creada: '2026-11-18T15:00:00Z', valor: 90_000, moneda: 'USD' },
    ], R)
    expect(r.semanas).toEqual([
      { semana: '2026-11-16', cantidad: 1, promedioUsd: 90_000, minimoUsd: 90_000, maximoUsd: 90_000 },
      { semana: '2026-11-09', cantidad: 2, promedioUsd: 150_000, minimoUsd: 100_000, maximoUsd: 200_000 },
    ])
    expect(r.total).toEqual({ cantidad: 3, promedioUsd: 130_000 })
  })
  it('usa el día de Buenos Aires: las 01:00 UTC del 1/12 todavía son 30/11', () => {
    const r = precioTasadoPorSemana([{ creada: '2026-12-01T01:00:00Z', valor: 1, moneda: 'USD' }], R)
    expect(r.total.cantidad).toBe(1)
  })
  it('deja afuera, contadas, las sin valor o en otra moneda', () => {
    const r = precioTasadoPorSemana([
      { creada: '2026-11-10T15:00:00Z', valor: null, moneda: 'USD' },
      { creada: '2026-11-10T15:00:00Z', valor: 5_000_000, moneda: 'ARS' },
      { creada: '2026-10-10T15:00:00Z', valor: 1, moneda: 'USD' },
    ], R)
    expect(r).toEqual({ semanas: [], total: { cantidad: 0, promedioUsd: null }, fuera: 2 })
  })
})
