import { describe, it, expect } from 'vitest'
import { decidirAccionEstado, estadoApObjetivo, type EntradaEstado } from './estado-portal'

const ml = (o: Partial<EntradaEstado>): EntradaEstado => ({
  portal: 'mercadolibre', objetivo: 'reservada', operacion: 'venta', listingStatus: 'published',
  marcas: {}, vivo: 'active', ...o,
})
const ap = (o: Partial<EntradaEstado>): EntradaEstado => ({
  portal: 'argenprop', objetivo: 'reservada', operacion: 'venta', listingStatus: 'published',
  marcas: {}, vivo: 'VIGENTE', ...o,
})

describe('MercadoLibre', () => {
  it('reservada → pausar', () => expect(decidirAccionEstado(ml({}))).toEqual({ tipo: 'pausar' }))
  it('vendida / dada de baja / descartada → cerrar (libera el cupo)', () => {
    for (const objetivo of ['vendida', 'dada_de_baja', 'descartada'] as const) {
      expect(decidirAccionEstado(ml({ objetivo }))).toEqual({ tipo: 'cerrar' })
    }
  })
  it('vendida con el aviso pausado por reserva → cerrar', () => {
    expect(decidirAccionEstado(ml({ objetivo: 'vendida', listingStatus: 'paused', vivo: 'paused', marcas: { pausado_por_estado: true } }))).toEqual({ tipo: 'cerrar' })
  })
  it('recién publicado (not_yet_active) → esperar, se reintenta en el próximo tick', () => {
    expect(decidirAccionEstado(ml({ vivo: 'not_yet_active' }))).toEqual({ tipo: 'esperar' })
    expect(decidirAccionEstado(ml({ objetivo: 'vendida', vivo: 'not_yet_active' }))).toEqual({ tipo: 'esperar' })
  })
  it('disponible: pausado por estado → reactivar; cerrado por estado → republicar', () => {
    expect(decidirAccionEstado(ml({ objetivo: 'disponible', listingStatus: 'paused', vivo: 'paused', marcas: { pausado_por_estado: true } }))).toEqual({ tipo: 'reactivar', llamar: true })
    expect(decidirAccionEstado(ml({ objetivo: 'disponible', listingStatus: 'closed', vivo: 'closed', marcas: { cerrado_por_estado: true } }))).toEqual({ tipo: 'republicar' })
  })
  it('disponible con marca pero el aviso ya activo → solo limpiar la marca, sin llamar a ML', () => {
    expect(decidirAccionEstado(ml({ objetivo: 'disponible', listingStatus: 'paused', vivo: 'active', marcas: { pausado_por_estado: true } }))).toEqual({ tipo: 'reactivar', llamar: false })
  })
  it('pausa manual: reservar no la marca y volver a disponible no la reactiva', () => {
    expect(decidirAccionEstado(ml({ listingStatus: 'paused', vivo: 'paused' }))).toEqual({ tipo: 'nada' })
    expect(decidirAccionEstado(ml({ objetivo: 'disponible', listingStatus: 'paused', vivo: 'paused' }))).toEqual({ tipo: 'nada' })
  })
  it('disponible sin marcas y activo → nada (idempotente)', () => {
    expect(decidirAccionEstado(ml({ objetivo: 'disponible' }))).toEqual({ tipo: 'nada' })
  })
  it('reservada con el aviso cerrado por venta → nada (sigue cerrado y marcado para volver)', () => {
    expect(decidirAccionEstado(ml({ listingStatus: 'closed', vivo: 'closed', marcas: { cerrado_por_estado: true } }))).toEqual({ tipo: 'nada' })
  })
  it('ya cerrado → nada', () => {
    expect(decidirAccionEstado(ml({ objetivo: 'vendida', listingStatus: 'closed', vivo: 'closed' }))).toEqual({ tipo: 'nada' })
  })
  it('listing failed, draft, pending o publishing → nada (el alta relee el estado)', () => {
    for (const listingStatus of ['failed', 'draft', 'pending', 'publishing']) {
      expect(decidirAccionEstado(ml({ listingStatus, vivo: null }))).toEqual({ tipo: 'nada' })
    }
  })
})

describe('Argenprop', () => {
  it('reservada → Reservado', () => expect(decidirAccionEstado(ap({}))).toEqual({ tipo: 'ap_estado', estado: 'reservado' }))
  it('vendida en venta → Vendido; en alquiler o temporario → Alquilado', () => {
    expect(decidirAccionEstado(ap({ objetivo: 'vendida' }))).toEqual({ tipo: 'ap_estado', estado: 'vendido' })
    expect(decidirAccionEstado(ap({ objetivo: 'vendida', operacion: 'alquiler' }))).toEqual({ tipo: 'ap_estado', estado: 'alquilado' })
    expect(decidirAccionEstado(ap({ objetivo: 'vendida', operacion: 'temporario' }))).toEqual({ tipo: 'ap_estado', estado: 'alquilado' })
  })
  it('dada de baja / descartada → Suspendido', () => {
    expect(decidirAccionEstado(ap({ objetivo: 'dada_de_baja' }))).toEqual({ tipo: 'ap_estado', estado: 'suspendido' })
    expect(decidirAccionEstado(ap({ objetivo: 'descartada' }))).toEqual({ tipo: 'ap_estado', estado: 'suspendido' })
  })
  it('de reservado (por estado) a vendido', () => {
    expect(decidirAccionEstado(ap({ objetivo: 'vendida', listingStatus: 'paused', vivo: 'RESERVADO', marcas: { pausado_por_estado: true } }))).toEqual({ tipo: 'ap_estado', estado: 'vendido' })
  })
  it('ya está como debe → nada', () => {
    expect(decidirAccionEstado(ap({ listingStatus: 'paused', vivo: 'RESERVADO', marcas: { pausado_por_estado: true } }))).toEqual({ tipo: 'nada' })
  })
  it('disponible: oculto por estado → Publicado; ya vigente → solo limpiar', () => {
    expect(decidirAccionEstado(ap({ objetivo: 'disponible', listingStatus: 'paused', vivo: 'VENDIDO', marcas: { pausado_por_estado: true } }))).toEqual({ tipo: 'ap_estado', estado: 'publicado' })
    expect(decidirAccionEstado(ap({ objetivo: 'disponible', listingStatus: 'paused', vivo: 'VIGENTE', marcas: { pausado_por_estado: true } }))).toEqual({ tipo: 'reactivar', llamar: false })
  })
  it('suspendido a mano: no se toca ni se reactiva', () => {
    expect(decidirAccionEstado(ap({ listingStatus: 'paused', vivo: 'SUSPENDIDO' }))).toEqual({ tipo: 'nada' })
    expect(decidirAccionEstado(ap({ objetivo: 'disponible', listingStatus: 'paused', vivo: 'SUSPENDIDO' }))).toEqual({ tipo: 'nada' })
  })
  it('eliminado y cerrado por estado → republicar al volver a disponible', () => {
    expect(decidirAccionEstado(ap({ objetivo: 'disponible', listingStatus: 'closed', vivo: 'ELIMINADO', marcas: { cerrado_por_estado: true } }))).toEqual({ tipo: 'republicar' })
    expect(decidirAccionEstado(ap({ objetivo: 'reservada', listingStatus: 'closed', vivo: 'ELIMINADO' }))).toEqual({ tipo: 'nada' })
  })
})

it('estadoApObjetivo', () => {
  expect(estadoApObjetivo('disponible', 'venta')).toBe('publicado')
  expect(estadoApObjetivo('vendida', 'alquiler')).toBe('alquilado')
})
