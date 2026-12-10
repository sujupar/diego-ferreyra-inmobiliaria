import { describe, it, expect } from 'vitest'
import {
  atributosMlDeFicha, valoresApDeFicha, descripcionMl, CARACTERISTICAS_FICHA,
  APTO_SI_ML, APTO_NO_ML,
} from './datos-de-ficha'

const base = {
  property_type: 'departamento', operation_type: 'venta',
  rooms: 3, bedrooms: 2, bathrooms: 1, garages: 1, age: 15, floor: 4,
  covered_area: 70, total_area: 80, apto_credito: null, apto_profesional: null,
  description: 'Lindo depto', title: null, neighborhood: 'Almagro', tour_3d_url: null,
}
const ml = (o = {}) => Object.fromEntries(atributosMlDeFicha({ ...base, ...o }).map(a => [a.id, a.value_id ?? a.value_name]))
const ap = (o = {}) => Object.fromEntries(Object.entries(valoresApDeFicha({ ...base, ...o })).map(([k, v]) => [k, v.value_id ?? v.value_name]))

describe('atributosMlDeFicha', () => {
  it('traduce las características con sus unidades', () => {
    expect(ml()).toEqual({
      ROOMS: '3', BEDROOMS: '2', FULL_BATHROOMS: '1', PARKING_LOTS: '1',
      PROPERTY_AGE: '15 años', COVERED_AREA: '70 m²', TOTAL_AREA: '80 m²', UNIT_FLOOR: '4',
    })
  })
  it('el piso va a UNIT_FLOOR (número de piso de la unidad), nunca a FLOORS', () => {
    expect(ml()).not.toHaveProperty('FLOORS')
    expect(ml({ property_type: 'ph', floor: 1 }).UNIT_FLOOR).toBe('1')
  })
  it('planta baja = 0; subsuelo no se manda; casa no lleva piso', () => {
    expect(ml({ floor: 0 }).UNIT_FLOOR).toBe('0')
    expect(ml({ floor: -1 })).not.toHaveProperty('UNIT_FLOOR')
    expect(ml({ property_type: 'casa', floor: 2 })).not.toHaveProperty('UNIT_FLOOR')
  })
  it('un 0 se manda (cocheras exigidas en depto); antigüedad 0 = A estrenar', () => {
    const r = ml({ garages: 0, bathrooms: 0, age: 0 })
    expect(r.PARKING_LOTS).toBe('0')
    expect(r.FULL_BATHROOMS).toBe('0')
    expect(r.PROPERTY_AGE).toBe('A estrenar')
  })
  it('un dato vacío no se manda (no borra lo del portal)', () => {
    const r = ml({ total_area: null, garages: null, age: null, floor: null })
    expect(r).not.toHaveProperty('TOTAL_AREA')
    expect(r).not.toHaveProperty('PARKING_LOTS')
    expect(r).not.toHaveProperty('PROPERTY_AGE')
    expect(r).not.toHaveProperty('UNIT_FLOOR')
  })
  it('aptos: Sí/No por value_id; sin definir no se manda', () => {
    expect(ml({ apto_credito: true, apto_profesional: false })).toMatchObject({
      SUITABLE_FOR_MORTGAGE_LOAN: APTO_SI_ML, PROFESSIONAL_USE_ALLOWED: APTO_NO_ML,
    })
    expect(ml()).not.toHaveProperty('SUITABLE_FOR_MORTGAGE_LOAN')
    expect(APTO_SI_ML).toBe('242085')
    expect(APTO_NO_ML).toBe('242084')
  })
})

describe('valoresApDeFicha', () => {
  it('traduce las características a los ids de Argenprop', () => {
    expect(ap()).toEqual({
      CANTIDAD_AMBIENTES: '3', CANTIDAD_DORMITORIOS: '2', CANTIDAD_BANOS: '1', CANTIDAD_COCHERAS: '1',
      ANTIGUEDAD: '15', SUPERFICIE_CUBIERTA: '70', SUPERFICIE_TOTAL: '80',
    })
  })
  it('0 se manda, vacío no', () => {
    expect(ap({ garages: 0, total_area: null })).toMatchObject({ CANTIDAD_COCHERAS: '0' })
    expect(ap({ total_area: null })).not.toHaveProperty('SUPERFICIE_TOTAL')
  })
  it('apto crédito solo en venta; apto profesional solo en departamento/PH', () => {
    expect(ap({ apto_credito: true, apto_profesional: true })).toMatchObject({ APTO_CREDITO: 'Sí', APTO_PROFESIONAL: 'Sí' })
    expect(ap({ apto_credito: false })).toMatchObject({ APTO_CREDITO: 'No' })
    expect(ap({ apto_credito: true, operation_type: 'alquiler' })).not.toHaveProperty('APTO_CREDITO')
    expect(ap({ apto_profesional: true, property_type: 'casa' })).not.toHaveProperty('APTO_PROFESIONAL')
    expect(ap({ apto_profesional: true, property_type: 'ph' })).toMatchObject({ APTO_PROFESIONAL: 'Sí' })
  })
})

describe('descripcionMl', () => {
  it('usa la descripción de la ficha, o el título sugerido si no hay', () => {
    expect(descripcionMl(base)).toBe('Lindo depto')
    expect(descripcionMl({ ...base, description: '' })).toBe('Departamento 3 amb Almagro')
  })
  it('con recorrido elegido en el asistente agrega el enlace (no se pierde al editar el texto)', () => {
    const p = { ...base, tour_3d_url: 'https://tour.ejemplo/x' }
    expect(descripcionMl(p, 'tour')).toBe('Lindo depto\n\nRecorrido virtual 360°: https://tour.ejemplo/x')
    expect(descripcionMl(p, 'video')).toBe('Lindo depto')
  })
})

it('CARACTERISTICAS_FICHA lista las 8 columnas que sigue el trigger', () => {
  expect([...CARACTERISTICAS_FICHA].sort()).toEqual(
    ['age', 'bathrooms', 'bedrooms', 'covered_area', 'floor', 'garages', 'rooms', 'total_area'],
  )
})
