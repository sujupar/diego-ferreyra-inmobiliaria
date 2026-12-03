import { describe, expect, it } from 'vitest'
import { clasificar, otraDireccion, type Insumos, type ProcesoLimpieza } from './limpieza'

const AHORA = new Date('2026-12-03T15:00:00Z')
const p = (o: Partial<ProcesoLimpieza> = {}): ProcesoLimpieza => ({
  id: 'a', stage: 'request', scheduled_date: null, origin: 'embudo', assigned_to: null, created_at: '2026-09-01T12:00:00Z',
  stage_changed_at: '2026-09-01T12:00:00Z', property_address: 'Yatay 540', neighborhood: null, tags: null, appraisal_id: null,
  ghl_opportunity_id: null, contact_id: 'c1', contacto: { full_name: 'Ana', email: null, phone_norm: null }, ...o,
})
const vacio: Insumos = { ultimos: new Map(), llamados: new Set(), conTareaFutura: new Set(), personasActivas: new Set(), revisados: new Set(), noCopias: new Set(), nombres: new Map([['u1', 'Lucas']]) }
const ver = (ps: ProcesoLimpieza[], i: Partial<Insumos> = {}) => clasificar(ps, { ...vacio, ...i }, AHORA)

describe('quieto', () => {
  it('más de 30 días sí, 30 justos no', () => {
    expect(ver([p({ created_at: '2026-11-02T15:00:00Z', stage_changed_at: null })])).toHaveLength(1)
    expect(ver([p({ created_at: '2026-11-03T15:00:00Z', stage_changed_at: null })])).toHaveLength(0)
  })
  it('un contacto, una tasación reciente o futura, una tarea futura o "revisado" lo sacan', () => {
    expect(ver([p()], { ultimos: new Map([['c1', '2026-11-20T12:00:00Z']]) })).toHaveLength(0)
    for (const dia of ['2026-11-25', '2026-12-03', '2026-12-10']) expect(ver([p({ stage: 'scheduled', scheduled_date: dia })])).toHaveLength(0)
    expect(ver([p()], { conTareaFutura: new Set(['a']) })).toHaveLength(0)
    expect(ver([p()], { revisados: new Set(['a']) })).toHaveLength(0)
    expect(ver([p()], { personasActivas: new Set(['c:c1']) })).toHaveLength(0)
    expect(ver([p({ contacto: { full_name: 'A', email: null, phone_norm: '1155' } })], { personasActivas: new Set(['t:1155']) })).toHaveLength(0)
  })
  it('cerrados, clase, comprador y colegas no entran', () => {
    for (const stage of ['captured', 'lost', 'comprador', 'clase_gratuita']) expect(ver([p({ stage })])).toHaveLength(0)
    expect(ver([p({ tags: ['colega'] })])).toHaveLength(0)
  })
})

describe('grupos', () => {
  it('copia gana a GHL; queda el más avanzado', () => {
    const r = ver([p({ ghl_opportunity_id: 'g' }), p({ id: 'b', stage: 'lost', created_at: '2026-11-30T12:00:00Z' }), p({ id: 'd', stage: 'scheduled', scheduled_date: '2026-12-20', assigned_to: 'u1', created_at: '2026-09-05T12:00:00Z' })])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ grupo: 'copia', dudoso: null, destino: { id: 'd', masAvanzado: true, asesor: 'Lucas' } })
  })
  it('por teléfono o email de otro contacto', () => {
    const otro = (c: object) => p({ id: 'b', contact_id: 'c2', stage: 'visited', created_at: '2026-11-30T12:00:00Z', stage_changed_at: '2026-11-30T12:00:00Z', contacto: { full_name: 'A', email: null, phone_norm: null, ...c } })
    expect(ver([p({ contacto: { full_name: 'A', email: 'X@y.com', phone_norm: null } }), otro({ email: 'x@y.com' })])[0].grupo).toBe('copia')
    expect(ver([p({ contacto: { full_name: 'A', email: null, phone_norm: '1155' } }), otro({ phone_norm: '1155' })])[0].grupo).toBe('copia')
    expect(ver([p(), otro({})])[0].grupo).toBe('frenado')
  })
  it('un proceso más viejo no la vuelve copia; "no es copia" tampoco', () => {
    expect(ver([p(), p({ id: 'b', stage: 'lost', created_at: '2026-08-01T12:00:00Z' })])[0].grupo).toBe('frenado')
    expect(ver([p(), p({ id: 'b', stage: 'lost', created_at: '2026-10-01T12:00:00Z' })], { noCopias: new Set(['a']) })[0].grupo).toBe('frenado')
  })
  it('de dos solicitudes solo la vieja es copia', () => {
    const r = ver([p(), p({ id: 'b', created_at: '2026-10-01T12:00:00Z', stage_changed_at: '2026-10-01T12:00:00Z' })])
    expect(r.map((f) => [f.id, f.grupo])).toEqual([['a', 'copia'], ['b', 'frenado']])
  })
  it('GHL: por id o histórico anterior a junio; con tasación es dudoso', () => {
    expect(ver([p({ stage: 'followup', ghl_opportunity_id: 'g' })])[0]).toMatchObject({ grupo: 'ghl', dudoso: null })
    expect(ver([p({ stage: 'followup', origin: 'historico', created_at: '2026-05-15T12:00:00Z' })])[0].grupo).toBe('ghl')
    expect(ver([p({ stage: 'followup', origin: 'historico' })])[0].grupo).toBe('frenado')
    expect(ver([p({ stage: 'followup', ghl_opportunity_id: 'g', appraisal_id: 't' })])[0].dudoso).toMatch(/tasación/)
  })
  it('copia con otra dirección es dudosa', () => {
    expect(ver([p(), p({ id: 'b', stage: 'lost', property_address: 'Mendoza 2300', created_at: '2026-10-01T12:00:00Z' })])[0].dudoso).toMatch(/otra propiedad/)
  })
})

describe('lo dudoso', () => {
  it('copia cuyo otro proceso está descartado', () => {
    expect(ver([p(), p({ id: 'b', stage: 'lost', created_at: '2026-10-01T12:00:00Z' })])[0].dudoso).toMatch(/descartado/)
  })
  it('importado con contactos registrados, aunque estén en un contacto repetido', () => {
    const r = ver([p({ stage: 'followup', ghl_opportunity_id: 'g', contacto: { full_name: 'A', email: null, phone_norm: '1155' } }), p({ id: 'b', contact_id: 'c2', stage: 'lost', contacto: { full_name: 'A', email: null, phone_norm: '1155' } })], { llamados: new Set(['c2']) })
    expect(r[0].dudoso).toMatch(/contactos registrados/)
  })
})

describe('otraDireccion', () => {
  const o = (a: string, b: string, n: string | null = null) => otraDireccion({ property_address: a, neighborhood: null }, { property_address: b, neighborhood: n })
  it.each([
    ['Díaz Vélez 100', 'diaz velez 100, CABA', null, false],
    ['Caballito', 'Yatay 540', 'Caballito', false],
    ['Solicitud de tasación — Ana', 'Yatay 540', null, false],
    ['Yatay 540, CABA', 'Mendoza 10, CABA', null, true],
  ])('%s / %s', (a, b, n, esperado) => expect(o(a, b, n)).toBe(esperado))
})
