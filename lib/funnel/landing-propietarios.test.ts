/**
 * Landing de propietarios de propiedades grandes (2026-12-04).
 * Ver docs/superpowers/specs/2026-12-04-landing-propietarios-premium-design.md.
 */
import { describe, it, expect } from 'vitest'
import { TASACION_PROPIETARIOS_CONTENT as P, TASACION_B_CONTENT as B, ambientesANumero } from './content'
import { SubmitSchema } from './submit-schema'
import { notaLandingPropietarios } from './create-funnel-lead'

const base = { funnel: 'tasacion', name: 'Ana', email: 'ana@gmail.com', phone: '+5491111111111' }

describe('contenido', () => {
  it('usa el MISMO caso real que la B: no hay un caso de valor alto verificado', () => {
    expect(P.hero.heroAmountBefore).toBe(B.hero.heroAmountBefore)
    expect(P.hero.heroAmountAfter).toBe(B.hero.heroAmountAfter)
    expect(P.hero.credit).toBe(B.hero.credit)
  })
  it('el filtro dice 3 ambientes o más, arriba y en el recuadro', () => {
    expect(P.hero.kicker).toMatch(/3 ambientes o más/)
    expect(P.qualifier.body).toMatch(/3 ambientes o más/)
  })
  it('el resaltado sigue apareciendo literal en el titular (el componente parte la línea por ahí)', () => {
    expect(P.hero.headlineB.startsWith(`Es ${P.hero.highlight}`)).toBe(true)
  })
  it('cada opción de ambientes se convierte a un número válido', () => {
    expect(P.form.ambientes.map(ambientesANumero)).toEqual([1, 2, 3, 4, 5])
  })
})

describe('ambientesANumero', () => {
  it('lo que no es un entero 1–20 da null', () => {
    for (const v of ['', 'x', '0', '-2', '21', null, undefined]) expect(ambientesANumero(v as string)).toBeNull()
  })
})

describe('esquema: barrio y ambientes nunca voltean un registro', () => {
  it('llegan bien y se guardan', () => {
    const d = SubmitSchema.parse({ ...base, neighborhood: 'Belgrano', rooms: 4, landingKey: 'propietarios' })
    expect(d.neighborhood).toBe('Belgrano')
    expect(d.rooms).toBe(4)
    expect(d.landingKey).toBe('propietarios')
  })
  it('basura → null, y el registro entra igual', () => {
    const d = SubmitSchema.parse({ ...base, neighborhood: { a: 1 }, rooms: '4', landingKey: 'otra' })
    expect(d.neighborhood).toBeNull()
    expect(d.rooms).toBeNull()
    expect(d.landingKey).toBeNull()
    expect(SubmitSchema.parse({ ...base, rooms: 4.5 }).rooms).toBeNull()
    expect(SubmitSchema.parse({ ...base, rooms: 99 }).rooms).toBeNull()
  })
  it('sin los campos (la landing de siempre) queda todo vacío', () => {
    const d = SubmitSchema.parse(base)
    expect(d.neighborhood).toBeNull()
    expect(d.rooms).toBeNull()
    expect(d.landingKey ?? null).toBeNull()
  })
})

describe('notaLandingPropietarios', () => {
  it('dice por qué landing entró, la zona y los ambientes', () => {
    expect(notaLandingPropietarios({ landingKey: 'propietarios', neighborhood: 'Belgrano', rooms: 4 })).toBe(
      'Llegó por la landing de propietarios de 3 ambientes o más (/tasacion-propietarios). Zona: Belgrano. Ambientes: 4.',
    )
    expect(notaLandingPropietarios({ landingKey: 'propietarios', rooms: 5 })).toMatch(/Ambientes: 5 o más\.$/)
  })
  it('de otra landing no agrega nada', () => {
    expect(notaLandingPropietarios({ neighborhood: 'Belgrano', rooms: 4 })).toBeNull()
  })
})
