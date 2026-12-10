import { describe, it, expect } from 'vitest'
import { bloqueoPorEstado, metadataTrasPublicar } from './tras-publicar'

describe('bloqueoPorEstado', () => {
  it('disponible publica; reservada, vendida, descartada no', () => {
    expect(bloqueoPorEstado({ commercial_status: 'disponible', status: 'approved' })).toBeNull()
    expect(bloqueoPorEstado({ commercial_status: 'reservada', status: 'approved' })).toMatch(/reservada/)
    expect(bloqueoPorEstado({ commercial_status: 'vendida', status: 'approved' })).toMatch(/vendida/)
    expect(bloqueoPorEstado({ commercial_status: 'disponible', status: 'descartada' })).toMatch(/descartada/)
  })
})

describe('metadataTrasPublicar', () => {
  const fresca = {
    ml_attributes: { A: 1 }, media_choice: 'tour', listing_type: 'free',
    borrador_titulo: 'T', borrador_descripcion: 'D', cerrado_por_estado: true, needs_update: true, cambios_ficha: ['titulo'],
    publicacion: { token: 'x' }, estado_objetivo: 'reservada', ids_anteriores: ['MLA1'],
  }
  it('ML: conserva el borrador del asistente, limpia el ciclo anterior, anota el id viejo', () => {
    expect(metadataTrasPublicar(fresca, { portal: 'mercadolibre', externalIdAnterior: 'MLA2', externalIdNuevo: 'MLA3', listingTypeUsado: 'silver' })).toEqual({
      ml_attributes: { A: 1 }, media_choice: 'tour', listing_type: 'silver',
      estado_objetivo: 'reservada', ids_anteriores: ['MLA1', 'MLA2'], needs_picture_check: true,
    })
  })
  it('primera publicación: sin ids_anteriores', () => {
    const r = metadataTrasPublicar({}, { portal: 'mercadolibre', externalIdAnterior: null, externalIdNuevo: 'MLA3' })
    expect(r).toEqual({ needs_picture_check: true })
  })
  it('mismo id (Argenprop reusa el código) no se anota como anterior', () => {
    const r = metadataTrasPublicar({ ap_estado: 'vendido' }, { portal: 'argenprop', externalIdAnterior: '60U6_a', externalIdNuevo: '60U6_a', codigo: '60U6_a', avisoId: 99 })
    expect(r).toEqual({ codigo: '60U6_a', aviso_id: 99, ap_estado: 'publicado' })
  })
})
