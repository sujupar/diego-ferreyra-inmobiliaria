import { describe, it, expect } from 'vitest'
import {
  marcasOpuestas, cambioPorAccion, metadataTrasEstado, MAX_INTENTOS_ESTADO,
  leerIntento, intentoReciente, marcaAlta, decidirAdopcion, alcanceDelTick,
} from './worker-decisiones'

const AHORA = '2026-12-10T12:00:00.000Z'

describe('marcasOpuestas', () => {
  it('reservar borra un cierre pendiente; vender borra una pausa pendiente; disponible borra las dos', () => {
    expect(marcasOpuestas('reservada')).toEqual(['needs_close_after_active'])
    expect(marcasOpuestas('vendida')).toEqual(['needs_pause_after_active'])
    expect(marcasOpuestas('disponible')).toEqual(['needs_pause_after_active', 'needs_close_after_active'])
  })
})

describe('cambioPorAccion', () => {
  it('nada y esperar no escriben', () => {
    expect(cambioPorAccion({ tipo: 'nada' }, 'mercadolibre', 'reservada')).toBeNull()
    expect(cambioPorAccion({ tipo: 'esperar' }, 'mercadolibre', 'reservada')).toBeNull()
  })
  it('pausar en ML deja paused + pausado_por_estado', () => {
    const c = cambioPorAccion({ tipo: 'pausar' }, 'mercadolibre', 'reservada')!
    expect(c.status).toBe('paused')
    expect(c.poner).toEqual({ pausado_por_estado: true })
  })
  it('cerrar deja closed + cerrado_por_estado y quita la marca de pausa', () => {
    const c = cambioPorAccion({ tipo: 'cerrar' }, 'mercadolibre', 'vendida')!
    expect(c.status).toBe('closed')
    expect(c.poner).toEqual({ cerrado_por_estado: true })
    expect(c.quitar).toContain('pausado_por_estado')
  })
  it('reactivar en AP anota ap_estado publicado', () => {
    const c = cambioPorAccion({ tipo: 'reactivar', llamar: true }, 'argenprop', 'disponible')!
    expect(c.status).toBe('published')
    expect(c.poner).toEqual({ ap_estado: 'publicado' })
  })
  it('republicar vuelve a la cola sin las claves del ciclo anterior', () => {
    const c = cambioPorAccion({ tipo: 'republicar' }, 'mercadolibre', 'disponible')!
    expect(c.status).toBe('pending')
    expect(c.aLaCola).toBe(true)
    expect(c.quitar).toEqual(expect.arrayContaining(['cerrado_por_estado', 'needs_update', 'publicacion']))
  })
  it('AP reservado: paused + ap_estado + pausado_por_estado', () => {
    const c = cambioPorAccion({ tipo: 'ap_estado', estado: 'reservado' }, 'argenprop', 'reservada')!
    expect(c.status).toBe('paused')
    expect(c.poner).toEqual({ ap_estado: 'reservado', pausado_por_estado: true })
  })
  it('AP publicado: published y quita las marcas', () => {
    const c = cambioPorAccion({ tipo: 'ap_estado', estado: 'publicado' }, 'argenprop', 'disponible')!
    expect(c.status).toBe('published')
    expect(c.quitar).toEqual(['pausado_por_estado', 'cerrado_por_estado'])
  })
})

describe('metadataTrasEstado', () => {
  const cambio = cambioPorAccion({ tipo: 'pausar' }, 'mercadolibre', 'reservada')
  it('éxito: aplica el cambio y borra el objetivo si sigue siendo el mismo', () => {
    const m = metadataTrasEstado({ estado_objetivo: 'reservada', ml_attributes: { a: 1 } }, 'reservada', { ok: true, cambio }, AHORA)
    expect(m).toEqual({ ml_attributes: { a: 1 }, pausado_por_estado: true })
  })
  it('éxito con un objetivo nuevo anotado mientras tanto: el nuevo queda', () => {
    const m = metadataTrasEstado({ estado_objetivo: 'vendida' }, 'reservada', { ok: true, cambio }, AHORA)
    expect(m.estado_objetivo).toBe('vendida')
    expect(m.pausado_por_estado).toBe(true)
  })
  it('éxito borra un fallo anterior', () => {
    const m = metadataTrasEstado({ estado_objetivo: 'reservada', estado_fallido: { objetivo: 'reservada', intentos: 1 } }, 'reservada', { ok: true, cambio: null }, AHORA)
    expect(m.estado_fallido).toBeUndefined()
  })
  it('fallo: suma intentos y conserva el objetivo hasta el tope', () => {
    let m: Record<string, unknown> = { estado_objetivo: 'reservada' }
    for (let i = 1; i < MAX_INTENTOS_ESTADO; i++) {
      m = metadataTrasEstado(m, 'reservada', { ok: false, motivo: 'ML caído' }, AHORA)
      expect(m.estado_objetivo).toBe('reservada')
      expect((m.estado_fallido as { intentos: number }).intentos).toBe(i)
    }
    m = metadataTrasEstado(m, 'reservada', { ok: false, motivo: 'ML caído' }, AHORA)
    expect(m.estado_objetivo).toBeUndefined()
    expect(m.estado_fallido).toEqual({ objetivo: 'reservada', intentos: MAX_INTENTOS_ESTADO, motivo: 'ML caído', fecha: AHORA })
  })
  it('fallo con un objetivo nuevo: no cuenta el intento y los contadores se reinician', () => {
    const m = metadataTrasEstado({ estado_objetivo: 'vendida', estado_fallido: { objetivo: 'reservada', intentos: 2 } }, 'reservada', { ok: false, motivo: 'x' }, AHORA)
    expect(m).toEqual({ estado_objetivo: 'vendida' })
  })
  it('un fallo de otro objetivo no suma a este', () => {
    const m = metadataTrasEstado({ estado_objetivo: 'vendida', estado_fallido: { objetivo: 'reservada', intentos: 2 } }, 'vendida', { ok: false, motivo: 'x' }, AHORA)
    expect((m.estado_fallido as { intentos: number }).intentos).toBe(1)
  })
})

describe('publicación sin duplicar', () => {
  it('leerIntento valida la forma', () => {
    expect(leerIntento({})).toBeNull()
    expect(leerIntento({ publicacion: { token: 1 } })).toBeNull()
    expect(leerIntento({ publicacion: { token: 't', desde: AHORA, titulo: 'X' } })).toEqual({ token: 't', desde: AHORA, titulo: 'X' })
  })
  it('intentoReciente: menos de 5 minutos espera', () => {
    const i = { token: 't', desde: AHORA }
    expect(intentoReciente(i, new Date(Date.parse(AHORA) + 4 * 60_000))).toBe(true)
    expect(intentoReciente(i, new Date(Date.parse(AHORA) + 6 * 60_000))).toBe(false)
    expect(intentoReciente(null, new Date())).toBe(false)
  })
  it('marcaAlta', () => {
    expect(marcaAlta('L1', 'T1')).toBe('pub:L1:T1')
  })
  it('decidirAdopcion: adopta el único con la marca, en cualquier estado salvo cerrado', () => {
    const marca = 'pub:L1:T1'
    expect(decidirAdopcion([], marca)).toEqual({ tipo: 'nuevo' })
    expect(decidirAdopcion([{ id: 'A', seller_custom_field: 'pub:L1:OTRO' }], marca)).toEqual({ tipo: 'nuevo' })
    expect(decidirAdopcion([{ id: 'A', seller_custom_field: marca, status: 'not_yet_active', permalink: 'u' }], marca))
      .toEqual({ tipo: 'adoptar', id: 'A', permalink: 'u' })
    expect(decidirAdopcion([{ id: 'A', seller_custom_field: marca, status: 'closed' }], marca)).toEqual({ tipo: 'nuevo' })
    expect(decidirAdopcion([{ id: 'A', seller_custom_field: marca }, { id: 'B', seller_custom_field: marca }], marca))
      .toEqual({ tipo: 'ambiguo', ids: ['A', 'B'] })
  })
})

describe('alcanceDelTick', () => {
  const ID = 'dbb1d757-1ab1-4d31-b9b9-668a454fb846'
  it('producción sin solo: completo', () => {
    expect(alcanceDelTick('inmodf.com.ar', null)).toEqual({ modo: 'completo' })
    expect(alcanceDelTick('WWW.inmodf.com.ar', '')).toEqual({ modo: 'completo' })
  })
  it('producción con solo: solo esas', () => {
    expect(alcanceDelTick('inmodf.com.ar', ID)).toEqual({ modo: 'solo', propiedades: [ID] })
  })
  it('vista previa sin solo: nada', () => {
    expect(alcanceDelTick('deploy-preview-140--algo.netlify.app', null).modo).toBe('nada')
  })
  it('vista previa con solo: solo esas; ids inválidos se descartan', () => {
    expect(alcanceDelTick('deploy-preview-140--algo.netlify.app', `${ID},no-es-uuid`)).toEqual({ modo: 'solo', propiedades: [ID] })
    expect(alcanceDelTick('deploy-preview-140--algo.netlify.app', 'no-es-uuid').modo).toBe('nada')
  })
})
