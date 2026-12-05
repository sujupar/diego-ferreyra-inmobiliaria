import { describe, expect, it } from 'vitest'
import { asesorDeLaLista, conNota, esPrueba, leerDecision, leerNota, puedeRevisar, sumarDias, textoDecision } from './revision'

const u = (role: string, activo = true, id = '11111111-1111-1111-1111-111111111111') => ({ id, profile: { role, is_active: activo } })
const OTRO = '22222222-2222-2222-2222-222222222222'
const HOY = '2026-12-04'

describe('puedeRevisar', () => {
  it('solicitudes: coordinación, admin y dueño activos', () => {
    expect(puedeRevisar(u('coordinador'), 'solicitudes')).toBe(true)
    expect(puedeRevisar(u('dueno'), 'solicitudes')).toBe(true)
    expect(puedeRevisar(u('asesor'), 'solicitudes')).toBe(false)
    expect(puedeRevisar(u('coordinador', false), 'solicitudes')).toBe(false)
    expect(puedeRevisar(null, 'solicitudes')).toBe(false)
  })
  it('coordinadas: asesor, admin y dueño; no la coordinación ni el abogado', () => {
    expect(puedeRevisar(u('asesor'), 'coordinadas')).toBe(true)
    expect(puedeRevisar(u('coordinador'), 'coordinadas')).toBe(false)
    expect(puedeRevisar(u('abogado'), 'coordinadas')).toBe(false)
  })
})

describe('asesorDeLaLista', () => {
  it('el asesor siempre ve las suyas aunque pida otro', () => {
    expect(asesorDeLaLista(u('asesor'), OTRO)).toBe(u('asesor').id)
  })
  it('dueño y admin: el pedido o todas', () => {
    expect(asesorDeLaLista(u('dueno'), OTRO)).toBe(OTRO)
    expect(asesorDeLaLista(u('admin'), null)).toBeNull()
    expect(asesorDeLaLista(u('admin'), 'no-es-id')).toBeNull()
  })
})

describe('leerDecision', () => {
  it('solicitudes no aceptan acciones de coordinadas', () => {
    expect(leerDecision({ accion: 'visita' }, 'solicitudes', HOY).ok).toBe(false)
    expect(leerDecision({ accion: 'llamar' }, 'coordinadas', HOY).ok).toBe(false)
  })
  it('llamar: mañana por defecto; no en el pasado ni a más de 180 días', () => {
    expect(leerDecision({ accion: 'llamar' }, 'solicitudes', HOY)).toEqual({ ok: true, valor: { accion: 'llamar', fecha: '2026-12-05' } })
    expect(leerDecision({ accion: 'llamar', fecha: '2026-12-03' }, 'solicitudes', HOY).ok).toBe(false)
    expect(leerDecision({ accion: 'llamar', fecha: '2027-12-03' }, 'solicitudes', HOY).ok).toBe(false)
    expect(leerDecision({ accion: 'llamar', fecha: '2026-02-30' }, 'solicitudes', HOY).ok).toBe(false)
  })
  it('descartar exige motivo y lo recorta', () => {
    expect(leerDecision({ accion: 'descartar', motivo: '  ' }, 'solicitudes', HOY).ok).toBe(false)
    const r = leerDecision({ accion: 'descartar', motivo: 'x'.repeat(400) }, 'coordinadas', HOY)
    expect(r.ok && r.valor.accion === 'descartar' && r.valor.motivo.length).toBe(300)
  })
  it('fecha: válida, futura y hora HH:MM opcional', () => {
    expect(leerDecision({ accion: 'fecha', fecha: '2026-12-10', hora: '15:30' }, 'coordinadas', HOY)).toEqual({ ok: true, valor: { accion: 'fecha', fecha: '2026-12-10', hora: '15:30' } })
    expect(leerDecision({ accion: 'fecha', fecha: '2026-12-10', hora: '' }, 'coordinadas', HOY)).toEqual({ ok: true, valor: { accion: 'fecha', fecha: '2026-12-10', hora: null } })
    expect(leerDecision({ accion: 'fecha', fecha: '2026-12-10', hora: '25:00' }, 'coordinadas', HOY).ok).toBe(false)
    expect(leerDecision({ accion: 'fecha', fecha: '2026-12-01' }, 'coordinadas', HOY).ok).toBe(false)
  })
  it('acciones sin datos', () => {
    expect(leerDecision({ accion: 'no_se_hizo' }, 'coordinadas', HOY)).toEqual({ ok: true, valor: { accion: 'no_se_hizo' } })
    expect(leerDecision(null, 'coordinadas', HOY).ok).toBe(false)
  })
})

describe('leerNota y textos', () => {
  it('nota: texto, con tope', () => {
    expect(leerNota({ nota: '' })).toEqual({ ok: true, valor: '' })
    expect(leerNota({ nota: 'x'.repeat(2001) }).ok).toBe(false)
    expect(leerNota({}).ok).toBe(false)
  })
  it('conNota suma la nota solo si hay', () => {
    expect(conNota('No responde', '  ')).toBe('No responde')
    expect(conNota('No responde', 'llamé 3 veces')).toBe('No responde. Nota: llamé 3 veces')
  })
  it('textoDecision', () => {
    expect(textoDecision({ accion: 'fecha', fecha: '2026-12-10', hora: '10:00' }, (f) => f)).toBe('Nueva fecha: 2026-12-10 a las 10:00')
  })
  it('sumarDias cruza meses', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('esPrueba', () => {
    expect(esPrueba({ direccion: '[TEST] x', nombre: null, email: null })).toBe(true)
    expect(esPrueba({ direccion: 'Av. 1', nombre: 'Julian Parra', email: null })).toBe(true)
    expect(esPrueba({ direccion: 'Av. 1', nombre: 'Ana', email: 'ana@x.com' })).toBe(false)
  })
})
