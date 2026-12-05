// crm-tablero-tarjetas (D2): columnas, orden dentro de cada columna, trabados y números de arriba.
import { describe, expect, it } from 'vitest'
import type { FilaCartera, ProximoPaso } from './cartera'
import type { EtapaCRM } from './etapas'
import {
  armarTablero,
  columnasDelTablero,
  fueraDelTablero,
  mostrarLista,
  numerosDeArriba,
  tiempoDeLaTarjeta,
} from './cartera-tablero'

// Miércoles 2/12/2026 10:40 de Argentina.
const AHORA = new Date('2026-12-02T13:40:00Z')
const ar = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00-03:00`).toISOString()
const TODAS: Record<EtapaCRM, number> = {
  solicitud: 1, coordinada: 1, no_realizada: 1, realizada: 1, entregada: 1,
  seguimiento: 1, clase_gratuita: 3, comprador: 2, captada: 1, descartado: 1,
}
let n = 0
function fila(p: Partial<FilaCartera> = {}): FilaCartera {
  n += 1
  const etapa: EtapaCRM = p.etapa ?? 'solicitud'
  return {
    id: p.id ?? `d-${n}`, contactoId: `c-${n}`, nombre: `Persona ${n}`, telefono: null, email: null,
    propiedad: '', direccion: '', etapa, abierto: !['captada', 'descartado'].includes(etapa), origen: 'embudo',
    asesor: null, creadoEn: ar('2026-12-01', '10:00'), cerradoEn: null, colega: false, anteriorAlRegistro: false,
    ultimoContacto: { at: ar('2026-12-01', '12:00'), que: 'llamada', resultado: 'no_atendio' },
    proximo: null, tasacion: null, llamadas: { llamadas: 0, sinAtender: 0, whatsapp: false, ultimoResultado: null, anteriorAlRegistro: false }, ...p,
  }
}
const tarea = (fecha: string, hora: string, titulo = 'Llamada 2'): ProximoPaso => ({
  clase: 'tarea', titulo, vence: { due_date: fecha, due_time: hora, all_day: false }, quien: null, espera: null, instante: ar(fecha, hora),
})
const tasacionEn = (fecha: string, hora: string) => ({ fecha, hora, instante: ar(fecha, hora), asesor: 'Tomás', direccion: 'x' })
const ids = (xs: FilaCartera[]) => xs.map((x) => x.id)
const COORD = { tipo: 'coordinacion' as const, personaId: 'c' }
const DUENO = { tipo: 'dueno' as const }
const ASESOR = { tipo: 'asesor' as const, personaId: 'a' }

describe('columnas', () => {
  it('cada vista ve sus etapas del embudo; lo de fuera se avisa con su cantidad', () => {
    expect(columnasDelTablero('dueno', TODAS)).toEqual(['solicitud', 'coordinada', 'no_realizada', 'realizada', 'entregada', 'seguimiento'])
    expect(columnasDelTablero('coordinacion', TODAS)).toEqual(['solicitud', 'coordinada', 'no_realizada'])
    expect(columnasDelTablero('asesor', { ...TODAS, solicitud: 0 })).toEqual(['coordinada', 'no_realizada', 'realizada', 'entregada', 'seguimiento'])
    expect(fueraDelTablero('dueno', TODAS, TODAS)).toEqual([{ etapa: 'clase_gratuita', total: 3 }, { etapa: 'comprador', total: 2 }])
    expect(fueraDelTablero('coordinacion', TODAS, TODAS)).toEqual([])
  })
  it('se muestra la Lista con modo lista, en cerrados o con una etapa puesta', () => {
    expect(mostrarLista({ modo: 'tablero', seg: 'abiertos', etapa: '' })).toBe(false)
    expect(mostrarLista({ modo: 'lista', seg: 'abiertos', etapa: '' })).toBe(true)
    expect(mostrarLista({ modo: 'tablero', seg: 'cerrados', etapa: '' })).toBe(true)
    expect(mostrarLista({ modo: 'tablero', seg: 'abiertos', etapa: 'comprador' })).toBe(true)
  })
})

describe('armarTablero', () => {
  it('lo urgente primero (sin contacto, de la que más espera; después vencidas), el resto en el orden elegido; trabados aparte', () => {
    const nueva = fila({ id: 'nueva', creadoEn: ar('2026-12-02', '09:00'), proximo: tarea('2026-12-02', '13:30') })
    const vieja = fila({ id: 'vieja', creadoEn: ar('2026-11-28', '09:00'), proximo: tarea('2026-12-03', '10:00') })
    const esperaMucho = fila({ id: 'espera-mucho', ultimoContacto: null, creadoEn: ar('2026-11-30', '10:00') })
    const esperaPoco = fila({ id: 'espera-poco', ultimoContacto: null, creadoEn: ar('2026-12-02', '10:00') })
    const vencida = fila({ id: 'vencida', creadoEn: ar('2026-11-29', '10:00'), proximo: tarea('2026-12-02', '10:00') })
    const trabado = fila({ id: 'trabado', creadoEn: ar('2026-09-01', '10:00'), ultimoContacto: null, anteriorAlRegistro: true })
    const coordinada = fila({ id: 'coord', etapa: 'coordinada', tasacion: tasacionEn('2026-12-03', '11:00') })
    const [sol, coo, nr] = armarTablero([nueva, vieja, esperaPoco, esperaMucho, vencida, trabado, coordinada], ['solicitud', 'coordinada', 'no_realizada'], COORD, 'nuevos', AHORA)
    expect(sol.etapa).toBe('solicitud')
    // 'trabado' entró en septiembre, antes del registro de llamadas: el 2/12 todavía no se afirma (crm-revisar-pendientes).
    expect(ids(sol.tarjetas)).toEqual(['espera-mucho', 'espera-poco', 'vencida', 'nueva', 'vieja', 'trabado'])
    expect(ids(sol.trabados)).toEqual([])
    expect(sol.total).toBe(6)
    expect(ids(coo.tarjetas)).toEqual(['coord'])
    expect(nr).toEqual({ etapa: 'no_realizada', total: 0, tarjetas: [], trabados: [] })
  })
  it('en la coordinación una tasación pasada no cuenta como vencida (es del asesor)', () => {
    const tasPasada = fila({
      id: 'tp', etapa: 'coordinada', creadoEn: ar('2026-11-20', '10:00'), tasacion: tasacionEn('2026-11-30', '11:00'),
      proximo: { clase: 'tasacion', titulo: 'Cargar el resultado de la tasación', vence: { due_date: '2026-11-30', due_time: '11:00', all_day: false }, quien: null, espera: null, instante: ar('2026-11-30', '11:00') },
    })
    const nueva = fila({ id: 'n', etapa: 'coordinada', creadoEn: ar('2026-12-01', '10:00') })
    const [, coo] = armarTablero([tasPasada, nueva], ['solicitud', 'coordinada'], COORD, 'nuevos', AHORA)
    expect(ids(coo.tarjetas)).toEqual(['n', 'tp'])
    // Para el dueño sí es vencida: va primero.
    const [, cooD] = armarTablero([tasPasada, nueva], ['solicitud', 'coordinada'], DUENO, 'nuevos', AHORA)
    expect(ids(cooD.tarjetas)).toEqual(['tp', 'n'])
  })
  it('trabados: del que se movió más recientemente al más viejo', () => {
    const a = fila({ id: 'a', etapa: 'seguimiento', creadoEn: ar('2026-03-01', '10:00'), ultimoContacto: null })
    const b = fila({ id: 'b', etapa: 'seguimiento', creadoEn: ar('2026-08-01', '10:00'), ultimoContacto: null })
    const [seg] = armarTablero([a, b], ['seguimiento'], DUENO, 'nuevos', new Date('2026-12-28T15:00:00Z'))
    expect(ids(seg.trabados)).toEqual(['b', 'a'])
  })
})

describe('tiempo de la tarjeta', () => {
  it('Solicitud: cuándo entró; las demás: el último contacto', () => {
    expect(tiempoDeLaTarjeta(fila({ creadoEn: ar('2026-12-02', '10:12') }), AHORA)).toBe('Entró hoy 10:12')
    expect(tiempoDeLaTarjeta(fila({ creadoEn: ar('2026-12-01', '10:12') }), AHORA)).toBe('Entró ayer 10:12')
    expect(tiempoDeLaTarjeta(fila({ etapa: 'seguimiento', ultimoContacto: { at: ar('2026-11-28', '10:00'), que: 'llamada', resultado: 'agendo' } }), AHORA)).toBe('Último contacto hace 4 días')
    expect(tiempoDeLaTarjeta(fila({ etapa: 'seguimiento', ultimoContacto: null }), AHORA)).toBe('Sin contacto registrado')
    expect(tiempoDeLaTarjeta(fila({ etapa: 'seguimiento', ultimoContacto: 'error' }), AHORA)).toBeNull()
  })
})

describe('números de arriba', () => {
  const OK = { ultimoContacto: 'ok' as const, tareas: 'ok' as const }
  const filas = [
    fila({ id: 'sc', ultimoContacto: null }),
    fila({ id: 'v', proximo: tarea('2026-12-02', '10:00') }),
    fila({ id: 'tm', etapa: 'coordinada', tasacion: tasacionEn('2026-12-03', '11:00') }),
    fila({ id: 'sa', etapa: 'realizada', asesor: null }),
    fila({ id: 'sm', etapa: 'seguimiento', asesor: { id: 'x', nombre: 'X', activo: true }, ultimoContacto: { at: ar('2026-11-10', '10:00'), que: 'llamada', resultado: 'agendo' }, creadoEn: ar('2026-11-05', '10:00') }),
    fila({ id: 'tr', creadoEn: ar('2026-09-01', '10:00'), ultimoContacto: null, anteriorAlRegistro: true }),
    fila({ id: 'col', colega: true, ultimoContacto: null }),
    // Una clase gratuita vieja no suma: no está en el tablero.
    fila({ id: 'cg', etapa: 'clase_gratuita', creadoEn: ar('2026-08-01', '10:00'), ultimoContacto: null }),
  ]
  const val = (xs: ReturnType<typeof numerosDeArriba>) => Object.fromEntries(xs.map((x) => [x.clave, x.valor]))
  it('coordinación', () => {
    const r = numerosDeArriba(filas, COORD, OK, AHORA)
    expect(r.map((x) => x.etiqueta)).toEqual(['Sin primer contacto', 'Llamada o mensaje vencido', 'Tasaciones hoy y mañana', 'Trabados +30 días'])
    // 'tr' entró antes del registro de llamadas: el 2/12 no cuenta como trabado.
    expect(val(r)).toEqual({ 'sin-contacto': 1, vencidas: 1, tasaciones: 1, viejo: 0 })
    expect(r.find((x) => x.clave === 'sin-contacto')?.filtro).toBe('sin-contacto')
    expect(r.find((x) => x.clave === 'vencidas')?.filtro).toBeUndefined()
  })
  it('dueño', () => {
    const r = numerosDeArriba(filas, DUENO, OK, AHORA)
    expect(r.map((x) => x.etiqueta)).toEqual(['Sin primer contacto', 'Sin asesor', 'Seguimiento sin movimiento', 'Tasaciones hoy y mañana', 'Trabados +30 días'])
    // Seguimiento sin movimiento cuenta desde el registro de llamadas (26/11): todavía 0.
    expect(val(r)).toEqual({ 'sin-contacto': 1, 'sin-asesor': 2, 'sin-movimiento': 0, tasaciones: 1, viejo: 0 })
    // Pasados 30 días desde el 26/11 sin nada registrado: 'tr' y 'sm' (su último contacto fue antes). La clase gratuita, nunca.
    expect(val(numerosDeArriba(filas, DUENO, OK, new Date('2026-12-28T15:00:00Z'))).viejo).toBe(2)
  })
  it('asesor', () => {
    const r = numerosDeArriba([fila({ id: 'h', etapa: 'coordinada', tasacion: tasacionEn('2026-12-02', '15:00') }), fila({ id: 'v', etapa: 'realizada', proximo: tarea('2026-12-01', '10:00', 'Entregar') }), fila({ id: 'n', etapa: 'entregada', proximo: null })], ASESOR, OK, AHORA)
    expect(r.map((x) => x.etiqueta)).toEqual(['Tasaciones de hoy', 'Tareas vencidas', 'Sin nada pendiente', 'Trabados +30 días'])
    expect(val(r)).toEqual({ hoy: 1, vencidas: 1, nada: 1, viejo: 0 })
  })
  it('lo vencido no cuenta los trabados (van plegados aparte)', () => {
    const r = numerosDeArriba([fila({ id: 'tv', creadoEn: ar('2026-09-01', '10:00'), ultimoContacto: { at: ar('2026-09-02', '10:00'), que: 'llamada', resultado: 'no_atendio' }, proximo: tarea('2026-09-03', '10:00') })], COORD, OK, AHORA)
    expect(val(r)).toMatchObject({ vencidas: 1, viejo: 0 })
    // Cuando ya está trabado, su tarea vencida deja de contar como vencida.
    expect(val(numerosDeArriba([fila({ id: 'tv', creadoEn: ar('2026-09-01', '10:00'), ultimoContacto: { at: ar('2026-09-02', '10:00'), que: 'llamada', resultado: 'no_atendio' }, proximo: tarea('2026-09-03', '10:00') })], COORD, OK, new Date('2026-12-28T15:00:00Z')))).toMatchObject({ vencidas: 0, viejo: 1 })
  })
  it('un número que depende de un dato que falló dice error, no 0', () => {
    const r = numerosDeArriba(filas, DUENO, { ultimoContacto: 'error', tareas: 'ok' }, AHORA)
    expect(val(r)).toMatchObject({ 'sin-contacto': 'error', 'sin-movimiento': 'error', viejo: 'error', 'sin-asesor': 2, tasaciones: 1 })
    const c = numerosDeArriba(filas, COORD, { ultimoContacto: 'ok', tareas: 'error' }, AHORA)
    expect(val(c)).toMatchObject({ vencidas: 'error', 'sin-contacto': 1 })
    expect(val(numerosDeArriba(filas, COORD, { ultimoContacto: 'error', tareas: 'ok' }, AHORA))).toMatchObject({ vencidas: 'error' })
  })
})
