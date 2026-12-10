import { describe, it, expect } from 'vitest'
import { leerCambiosFicha, cambiosMlDesdeFicha, cambiosApDesdeFicha } from './cambios-ficha'

const p = { asking_price: 210000, photos: ['https://a/1.jpg', 'data:image/png;base64,xx', 'https://a/2.jpg'], expensas: 600000 }

describe('leerCambiosFicha', () => {
  it('solo campos conocidos y sin repetir', () => {
    expect(leerCambiosFicha({ cambios_ficha: ['precio', 'precio', 'titulo', 'expensas', 'otro'] })).toEqual(['precio', 'expensas', 'titulo'])
  })
  it('marca vieja sin cambios_ficha → lista vacía (no se envía nada)', () => {
    expect(leerCambiosFicha({ needs_update: true })).toEqual([])
  })
  it('metadata null/no objeto → lista vacía', () => {
    expect(leerCambiosFicha(null)).toEqual([])
    expect(leerCambiosFicha(undefined)).toEqual([])
  })
})

describe('desde la ficha', () => {
  it('ML: solo lo marcado; expensas con ARS; fotos sin base64', () => {
    expect(cambiosMlDesdeFicha(['expensas'], p)).toEqual({ valores: { MAINTENANCE_FEE: { value_name: '600000 ARS' } } })
    expect(cambiosMlDesdeFicha(['precio', 'fotos'], p)).toEqual({ valores: {}, precio: 210000, fotos: ['https://a/1.jpg', 'https://a/2.jpg'] })
  })

  it('ML: expensas borradas en la ficha vacían el dato (ML_VALOR_VACIO no es null, así que se manda null igual)', () => {
    expect(cambiosMlDesdeFicha(['expensas'], { ...p, expensas: null })).toEqual({ valores: { MAINTENANCE_FEE: null } })
  })

  it('expensas borradas en la ficha vacían el dato', () => {
    expect(cambiosApDesdeFicha(['expensas'], { ...p, expensas: null })).toEqual({ valores: { EXPENSAS: null } })
  })

  it('AP: precio y fotos', () => {
    expect(cambiosApDesdeFicha(['precio', 'fotos'], p)).toEqual({ valores: {}, precio: 210000, fotos: ['https://a/1.jpg', 'https://a/2.jpg'] })
  })

  it('sin campos marcados → objeto sin nada que enviar', () => {
    expect(cambiosMlDesdeFicha([], p)).toEqual({ valores: {} })
    expect(cambiosApDesdeFicha([], p)).toEqual({ valores: {} })
  })

  it('sin fotos publicables (todas borradas o base64) → NO manda fotos, para no vaciar el aviso', () => {
    const sinFotos = { ...p, photos: ['data:image/png;base64,xx', 'http://inseguro/1.jpg'] }
    expect(cambiosMlDesdeFicha(['fotos'], sinFotos)).toEqual({ valores: {} })
    expect(cambiosApDesdeFicha(['fotos'], sinFotos)).toEqual({ valores: {} })
  })

  it('sin fotos publicables con photos vacío/null → tampoco manda fotos', () => {
    expect(cambiosMlDesdeFicha(['fotos'], { ...p, photos: [] })).toEqual({ valores: {} })
    expect(cambiosMlDesdeFicha(['fotos'], { ...p, photos: null })).toEqual({ valores: {} })
    expect(cambiosApDesdeFicha(['fotos'], { ...p, photos: null })).toEqual({ valores: {} })
  })
})

describe('la ficha manda: título, texto, características y aptos', () => {
  const f = {
    ...p, title: 'Depto luminoso con balcón', description: 'Texto nuevo', property_type: 'departamento',
    operation_type: 'venta', neighborhood: 'Almagro', tour_3d_url: 'https://tour/x',
    rooms: 3, bedrooms: 2, bathrooms: 1, garages: 0, age: 0, floor: 4, covered_area: 70, total_area: null,
    apto_credito: true, apto_profesional: null,
  }
  it('ML: título y texto (el texto con el recorrido si el borrador lo eligió)', () => {
    expect(cambiosMlDesdeFicha(['titulo', 'descripcion'], f, { mediaChoice: 'tour' })).toEqual({
      valores: {}, titulo: 'Depto luminoso con balcón', descripcion: 'Texto nuevo\n\nRecorrido virtual 360°: https://tour/x',
    })
  })
  it('ML: características alinea las ocho; 0 se manda; vacío no borra', () => {
    expect(cambiosMlDesdeFicha(['caracteristicas'], f).valores).toEqual({
      ROOMS: { value_name: '3' }, BEDROOMS: { value_name: '2' }, FULL_BATHROOMS: { value_name: '1' },
      PARKING_LOTS: { value_name: '0' }, PROPERTY_AGE: { value_name: 'A estrenar' },
      COVERED_AREA: { value_name: '70 m²' }, UNIT_FLOOR: { value_name: '4' },
    })
  })
  it('ML: el FLOORS que escribió la plataforma (igual al piso de la ficha) se vacía', () => {
    expect(cambiosMlDesdeFicha(['caracteristicas'], f, { floorsVivo: '4' }).valores.FLOORS).toBeNull()
    expect(cambiosMlDesdeFicha(['caracteristicas'], f, { floorsVivo: '12' }).valores).not.toHaveProperty('FLOORS')
    expect(cambiosMlDesdeFicha(['caracteristicas'], f).valores).not.toHaveProperty('FLOORS')
  })
  it('ML: aptos por separado, sin definir no se manda', () => {
    expect(cambiosMlDesdeFicha(['apto_credito', 'apto_profesional'], f).valores).toEqual({
      SUITABLE_FOR_MORTGAGE_LOAN: { value_id: '242085' },
    })
  })
  it('AP: título (hasta 80), texto sin recorrido, características y aptos', () => {
    expect(cambiosApDesdeFicha(['titulo', 'descripcion', 'caracteristicas', 'apto_credito'], f)).toEqual({
      titulo: 'Depto luminoso con balcón', descripcion: 'Texto nuevo',
      valores: {
        CANTIDAD_AMBIENTES: { value_name: '3' }, CANTIDAD_DORMITORIOS: { value_name: '2' },
        CANTIDAD_BANOS: { value_name: '1' }, CANTIDAD_COCHERAS: { value_name: '0' },
        ANTIGUEDAD: { value_name: '0' }, SUPERFICIE_CUBIERTA: { value_name: '70' },
        APTO_CREDITO: { value_name: 'Sí' },
      },
    })
  })
  it('título vacío en la ficha → el sugerido', () => {
    expect(cambiosMlDesdeFicha(['titulo'], { ...f, title: '' }).titulo).toBe('Departamento 3 amb Almagro')
    expect(cambiosApDesdeFicha(['titulo'], { ...f, title: null }).titulo).toBe('Departamento 3 amb en Almagro')
  })
})
