// crm-lista-retoque: "Entró", la dirección provisoria y el color de cada etapa.
import { describe, expect, it } from 'vitest'
import { cuandoEntro } from './formato-fecha'
import { direccionReal, subtituloDeFila } from './cartera-pantalla'
import { colorDeEtapa } from './color-etapa'
import { filtrarFilas, type FilaComun } from './cartera'
import { FILTROS_DEFECTO } from './cartera-url'

// 2026-12-01 (martes) 16:30 UTC = 13:30 de Argentina.
const ahora = new Date('2026-12-01T16:30:00Z')

describe('cuandoEntro (D2)', () => {
  it('hoy, con la hora argentina', () => expect(cuandoEntro('2026-12-01T13:12:00Z', ahora)).toBe('hoy 10:12'))
  it('a las 00:30 de hoy en Argentina, aunque en UTC sea el mismo día', () => expect(cuandoEntro('2026-12-01T03:30:00Z', ahora)).toBe('hoy 0:30'))
  it('ayer a la noche en Argentina (hoy en UTC)', () => expect(cuandoEntro('2026-12-01T01:40:00Z', ahora)).toBe('ayer 22:40'))
  it('ayer', () => expect(cuandoEntro('2026-11-30T21:40:00Z', ahora)).toBe('ayer 18:40'))
  it('de 2 a 6 días', () => {
    expect(cuandoEntro('2026-11-29T15:00:00Z', ahora)).toBe('hace 2 días')
    expect(cuandoEntro('2026-11-25T15:00:00Z', ahora)).toBe('hace 6 días')
  })
  it('desde los 7 días, la fecha de este año', () => expect(cuandoEntro('2026-11-24T15:00:00Z', ahora)).toBe('24 nov'))
  it('otro año, con el año', () => expect(cuandoEntro('2025-03-03T15:00:00Z', ahora)).toBe('3 mar 2025'))
  it('futuro (reloj desfasado) → "recién"', () => expect(cuandoEntro('2026-12-01T16:31:00Z', ahora)).toBe('recién'))
  it('fecha que no se entiende → vacío', () => expect(cuandoEntro('no', ahora)).toBe(''))
})

describe('direccionReal (D4)', () => {
  it('las provisorias quedan vacías', () => {
    expect(direccionReal('Solicitud de tasación — Diego')).toBe('')
    expect(direccionReal('Clase Gratuita — Ana')).toBe('')
    expect(direccionReal('[Importado GHL] Carla')).toBe('')
    expect(direccionReal('[Importado GHL] Juan 2')).toBe('')
  })
  it('una dirección real queda igual', () => {
    expect(direccionReal('Thames 640')).toBe('Thames 640')
    expect(direccionReal('  Yatay 540 ')).toBe('Yatay 540')
    expect(direccionReal('')).toBe('')
  })
})

const fila = (o: Partial<FilaComun>): FilaComun =>
  ({ propiedad: '', direccion: '', telefono: null, origen: 'embudo', ...o }) as FilaComun

describe('subtituloDeFila sin direcciones provisorias', () => {
  it('sin dirección ni propiedad, en la lista dice el origen', () => {
    expect(subtituloDeFila(fila({ direccion: 'Solicitud de tasación — Diego' }), 'cartera')).toBe('Embudo')
  })
  it('en la tarjeta del tablero no repite el origen', () => {
    expect(subtituloDeFila(fila({ direccion: 'Solicitud de tasación — Diego' }), 'cartera', { conOrigen: false })).toBe('')
  })
  it('con propiedad, solo la propiedad', () => {
    expect(subtituloDeFila(fila({ propiedad: 'Casa 3 amb · Villa Ballester', direccion: '[Importado GHL] Carla' }), 'cartera')).toBe('Casa 3 amb · Villa Ballester')
  })
  it('sin origen conocido y sin nada, vacío', () => {
    expect(subtituloDeFila(fila({ origen: null, direccion: '[Importado GHL] Carla' }), 'cartera')).toBe('')
  })
  it('con dirección real, como siempre', () => {
    expect(subtituloDeFila(fila({ propiedad: 'PH 4 amb · Colegiales', direccion: 'Conesa 1250' }), 'cartera')).toBe('PH 4 amb · Colegiales · Conesa 1250')
  })
  it('en Contactos tampoco muestra la provisoria', () => {
    expect(subtituloDeFila(fila({ telefono: '11 5555 0142', direccion: 'Solicitud de tasación — Diego' }), 'contactos')).toBe('11 5555 0142')
  })
})

describe('colorDeEtapa (D1)', () => {
  it('las columnas del tablero tienen su color; el resto, gris', () => {
    expect(colorDeEtapa('solicitud')).toBe('bg-[#2342A8]')
    expect(colorDeEtapa('seguimiento')).toBe('bg-[#B07A1E]')
    expect(colorDeEtapa('captada')).toBe('bg-muted-foreground')
    expect(colorDeEtapa('descartado')).toBe('bg-muted-foreground')
  })
})

describe('buscador (auditoría de artefactos 11)', () => {
  const filas = [
    fila({ id: 'a', abierto: true, etapa: 'solicitud', nombre: 'Diego', direccion: 'Solicitud de tasación — Diego', creadoEn: '2026-12-01T13:00:00Z' }),
    fila({ id: 'b', abierto: true, etapa: 'solicitud', nombre: 'Ana', direccion: 'Thames 640', creadoEn: '2026-12-01T13:00:00Z' }),
  ]
  const busca = (q: string) => filtrarFilas(filas, { ...FILTROS_DEFECTO, q }, ahora).map((f) => f.id)
  it('"tasación" no trae a quien solo la tiene en la dirección provisoria', () => expect(busca('tasacion')).toEqual([]))
  it('el nombre y la calle real siguen encontrando', () => {
    expect(busca('diego')).toEqual(['a'])
    expect(busca('thames')).toEqual(['b'])
  })
})
