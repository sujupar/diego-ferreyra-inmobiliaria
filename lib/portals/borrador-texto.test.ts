import { describe, it, expect } from 'vitest'
import { parcheBorrador, fichaConBorrador, parcheFichaAlPublicar } from './borrador-texto'

const ficha = { title: 'Título de la ficha', description: 'Texto de la ficha', otra: 1 }

describe('borrador de título y texto del asistente', () => {
  it('el PATCH guarda en el borrador; título vacío no pisa', () => {
    expect(parcheBorrador({ title: '  Nuevo   título ', description: 'Nuevo texto' })).toEqual({ borrador_titulo: 'Nuevo título', borrador_descripcion: 'Nuevo texto' })
    expect(parcheBorrador({ title: '' })).toEqual({})
    expect(parcheBorrador({ title: 'x'.repeat(80) }).borrador_titulo).toHaveLength(60)
  })
  it('la ficha con el borrador encima (lo que se va a publicar)', () => {
    expect(fichaConBorrador(ficha, { borrador_titulo: 'B', borrador_descripcion: 'C' })).toEqual({ ...ficha, title: 'B', description: 'C' })
    expect(fichaConBorrador(ficha, {})).toEqual(ficha)
    expect(fichaConBorrador(ficha, null)).toEqual(ficha)
  })
  it('al publicar se escribe en la ficha solo lo que cambió', () => {
    expect(parcheFichaAlPublicar(ficha, { borrador_titulo: 'B' })).toEqual({ title: 'B' })
    expect(parcheFichaAlPublicar(ficha, { borrador_titulo: 'Título de la ficha', borrador_descripcion: 'Texto de la ficha' })).toEqual({})
    expect(parcheFichaAlPublicar(ficha, undefined)).toEqual({})
  })
})
