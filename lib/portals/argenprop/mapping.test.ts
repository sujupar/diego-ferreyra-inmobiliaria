import { describe, it, expect } from 'vitest'
import { propertyToAvisoDto, parseCalleFromAddress } from './mapping'

const prop = {
  id: '11111111-2222-3333-4444-555566667777',
  property_type: 'departamento', operation_type: 'venta',
  title: 'Lindo 3 amb', description: 'x'.repeat(120),
  asking_price: 120000.4, currency: 'USD',
  address: 'Av. Cabildo 1234', neighborhood: 'Belgrano', city: 'CABA',
  latitude: -34.56, longitude: -58.45,
  rooms: 3, bedrooms: 2, bathrooms: 1, garages: 1,
  covered_area: 95, total_area: 110, age: 15, expensas: 50000,
  photos: ['https://cdn/x/1.jpg', 'https://cdn/x/2.jpg'],
  video_url: 'https://youtu.be/abc', tour_3d_url: 'https://tour/xyz',
} as never

const opts = { idAnunciante: 281022, codigo: '60U6_abc', localidadId: 'LOCALIDAD_2102', barrioId: 'BARRIO_15' }

describe('propertyToAvisoDto', () => {
  const dto = propertyToAvisoDto(prop, opts)

  it('arma IdAnunciante, Codigo, Categoria, Publicacion', () => {
    expect(dto.IdAnunciante).toBe(281022)
    expect(dto.Codigo).toBe('60U6_abc')
    expect(dto.Categoria).toEqual({ Tipo: 'DEPARTAMENTO' })
    expect(dto.Publicacion).toEqual({ Visible: true })
  })

  it('Precio toma operación/moneda y redondea el monto', () => {
    expect(dto.Precio).toEqual({ Monto: 120000, Moneda: 'USD', Operacion: 'VENTA', Mostrar: true })
  })

  it('Caracteristicas: numéricas como number, con los Ids reales', () => {
    const byId = Object.fromEntries(dto.Caracteristicas.map(c => [c.Id, c.Valor]))
    expect(byId.CANTIDAD_AMBIENTES).toBe(3)
    expect(byId.CANTIDAD_DORMITORIOS).toBe(2)
    expect(byId.SUPERFICIE_CUBIERTA).toBe(95)
    expect(byId.ANTIGUEDAD).toBe(15)
    // TIPO_OPERACION / MONEDA NO van como Caracteristica (van a Precio)
    expect(byId.TIPO_OPERACION).toBeUndefined()
    expect(byId.MONEDA).toBeUndefined()
  })


  it('el aviso lleva hasta 30 fotos (AP_MAX_FOTOS_AVISO)', () => {
    const fotos = Array.from({ length: 35 }, (_, i) => `https://cdn/x/f${i}.jpg`)
    const d = propertyToAvisoDto({ ...(prop as object), photos: fotos } as never, opts)
    const soloFotos = d.Multimedia.filter((m: { Tipo: string }) => m.Tipo === 'FOTO')
    expect(soloFotos).toHaveLength(30)
    expect(soloFotos[0].Url).toBe('https://cdn/x/f0.jpg')
  })

  it('una foto incrustada (base64) NUNCA viaja en Multimedia — Argenprop la rechaza con "Multimedia.Url"', () => {
    const d = propertyToAvisoDto({ ...(prop as object), photos: ['data:image/png;base64,iVBORw0KGgo=', 'https://cdn/x/1.jpg'] } as never, opts)
    const soloFotos = d.Multimedia.filter((m: { Tipo: string }) => m.Tipo === 'FOTO')
    expect(soloFotos).toEqual([{ Tipo: 'FOTO', Url: 'https://cdn/x/1.jpg' }])
  })

  it('Multimedia: fotos + video + tour con sus Tipos', () => {
    expect(dto.Multimedia).toContainEqual({ Tipo: 'FOTO', Url: 'https://cdn/x/1.jpg' })
    expect(dto.Multimedia).toContainEqual({ Tipo: 'VIDEO', Url: 'https://youtu.be/abc' })
    expect(dto.Multimedia).toContainEqual({ Tipo: 'TOUR', Url: 'https://tour/xyz' })
  })

  it('Localizacion: Calle parseada + Localidad + Barrio', () => {
    expect(dto.Localizacion.Calle).toEqual({ Nombre: 'Av. Cabildo', Numero: '1234' })
    expect(dto.Localizacion.Localidad).toEqual({ Id: 'LOCALIDAD_2102' })
    expect(dto.Localizacion.Barrio).toEqual({ Id: 'BARRIO_15' })
    expect(dto.Localizacion.Latitud).toBe(-34.56)
  })

  it('overrides pisan el prellenado (ej. subtipo PH y estado)', () => {
    const d2 = propertyToAvisoDto(prop, {
      ...opts,
      attributeOverrides: { SUBTIPO: { value_id: 'LOFT' }, ESTADO_PROPIEDAD: { value_id: 'EXCELENTE' } },
    })
    expect(d2.Categoria).toEqual({ Tipo: 'DEPARTAMENTO', Subtipo: 'LOFT' })
    const byId = Object.fromEntries(d2.Caracteristicas.map(c => [c.Id, c.Valor]))
    expect(byId.ESTADO_PROPIEDAD).toBe('EXCELENTE')
  })

  it('sin barrio no incluye Barrio en Localizacion', () => {
    const d3 = propertyToAvisoDto(prop, { ...opts, barrioId: null })
    expect(d3.Localizacion.Barrio).toBeUndefined()
  })

  it('EXPENSAS en formato argentino ("600.000") no se lee como 600 (miles con punto)', () => {
    // El override llega como texto tipeado en el wizard o en la visita —
    // "600.000" es 600 mil pesos, no 600. Number(...).replace(/[^\d.-]/g,'')
    // deja pasar el punto y lo lee como decimal: 600.000 → 600.
    const d = propertyToAvisoDto(prop, { ...opts, attributeOverrides: { EXPENSAS: { value_name: '600.000' } } })
    const byId = Object.fromEntries(d.Caracteristicas.map(c => [c.Id, c.Valor]))
    expect(byId.EXPENSAS).toBe(600000)
  })

  it('APTO_CREDITO va al campo AptoCredito, no a Caracteristicas', () => {
    const d4 = propertyToAvisoDto(prop, {
      ...opts,
      attributeOverrides: { APTO_CREDITO: { value_name: 'Sí' }, APTO_PROFESIONAL: { value_name: 'Sí' } },
    })
    expect(d4.AptoCredito).toBe(true)
    expect(d4.Caracteristicas.find(c => c.Id === 'APTO_CREDITO')).toBeUndefined()
    expect(d4.Caracteristicas.find(c => c.Id === 'APTO_PROFESIONAL')?.Valor).toBe(true)
  })
})

describe('propertyToAvisoDto — la ficha manda', () => {
  const car = (d: ReturnType<typeof propertyToAvisoDto>, id: string) => d.Caracteristicas.find(c => c.Id === id)?.Valor
  it('apto crédito de la ficha va en venta y no en alquiler (PUB003)', () => {
    const venta = propertyToAvisoDto({ ...(prop as object), apto_credito: true } as never, opts)
    expect(venta.AptoCredito).toBe(true)
    const alquiler = propertyToAvisoDto({ ...(prop as object), apto_credito: true, operation_type: 'alquiler' } as never, opts)
    expect(alquiler.AptoCredito).toBeUndefined()
  })
  it('un override viejo del asistente no pisa un dato de la ficha, pero completa uno vacío', () => {
    const d = propertyToAvisoDto({ ...(prop as object), rooms: 3, garages: null } as never, {
      ...opts, attributeOverrides: { CANTIDAD_AMBIENTES: { value_name: '9' }, CANTIDAD_COCHERAS: { value_name: '2' } },
    })
    expect(car(d, 'CANTIDAD_AMBIENTES')).toBe(3)
    expect(car(d, 'CANTIDAD_COCHERAS')).toBe(2)
  })
  it('cocheras 0 se manda', () => {
    const d = propertyToAvisoDto({ ...(prop as object), garages: 0 } as never, opts)
    expect(car(d, 'CANTIDAD_COCHERAS')).toBe(0)
  })
})

describe('parseCalleFromAddress', () => {
  it('extrae calle + altura de un blob con sufijo barrio/ciudad', () => {
    expect(parseCalleFromAddress('José Luis Cantilo 4300, Villa Devoto, Capital Federal'))
      .toEqual({ Nombre: 'José Luis Cantilo', Numero: '4300' })
  })
  it('formato simple "Calle 1234"', () => {
    expect(parseCalleFromAddress('Av. Cabildo 1234')).toEqual({ Nombre: 'Av. Cabildo', Numero: '1234' })
  })
  it('sin altura → S/N', () => {
    expect(parseCalleFromAddress('Lares de Canning, Lares de Canning, Tristán Suárez').Numero).toBe('S/N')
  })
})
