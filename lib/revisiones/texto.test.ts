import { describe, expect, it } from 'vitest'
import { segmentos } from './texto'

describe('partir el texto de un mensaje', () => {
  it('texto liso queda en un segmento', () => {
    expect(segmentos('Hola Laura')).toEqual([{ texto: 'Hola Laura' }])
  })
  it('*negrita* como en WhatsApp', () => {
    expect(segmentos('Quedamos el *martes 15* en casa')).toEqual([{ texto: 'Quedamos el ' }, { texto: 'martes 15', negrita: true }, { texto: ' en casa' }])
  })
  it('[[resaltado]] marca la diferencia entre marketing y utilidad', () => {
    expect(segmentos('Hola. [[Mirá esto.]] Fin')).toEqual([{ texto: 'Hola. ' }, { texto: 'Mirá esto.', resaltado: true }, { texto: ' Fin' }])
  })
  it('un asterisco suelto o corchetes sin cerrar quedan como texto', () => {
    expect(segmentos('5 * 3 y [[abierto')).toEqual([{ texto: '5 * 3 y [[abierto' }])
  })
  it('los símbolos de HTML no se interpretan: viajan como texto', () => {
    expect(segmentos('<b>hola</b>')).toEqual([{ texto: '<b>hola</b>' }])
  })
  it('vacío no genera segmentos', () => {
    expect(segmentos('')).toEqual([])
  })
})
