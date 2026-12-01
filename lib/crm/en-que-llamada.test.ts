// crm-en-que-llamada-va: la racha de la cadencia contada de lo registrado (D1) y su texto (D3).
import { describe, expect, it } from 'vitest'
import { enQueLlamada, textoLlamadas } from './en-que-llamada'
import type { IntentoDeCadencia } from './cadencia'

let n = 0
const i = (kind: 'call' | 'whatsapp_sent', minuto: number, call_outcome: IntentoDeCadencia['call_outcome'] = kind === 'call' ? 'no_atendio' : null, voided_at: string | null = null): IntentoDeCadencia => {
  n += 1
  const at = new Date(Date.UTC(2026, 11, 1, 13, minuto)).toISOString()
  return { id: `i${n}`, deal_id: 'd', kind, call_outcome, occurred_at: at, created_at: at, voided_at }
}

describe('enQueLlamada (D1)', () => {
  it('sin intentos', () => expect(enQueLlamada([])).toEqual({ llamadas: 0, sinAtender: 0, whatsapp: false, ultimoResultado: null, anteriorAlRegistro: false }))
  it('dos sin atender', () => expect(enQueLlamada([i('call', 1), i('call', 2)])).toEqual({ llamadas: 2, sinAtender: 2, whatsapp: false, ultimoResultado: 'no_atendio', anteriorAlRegistro: false }))
  it('tres sin atender y WhatsApp', () => expect(enQueLlamada([i('call', 1), i('call', 2), i('call', 3), i('whatsapp_sent', 4)])).toMatchObject({ sinAtender: 3, whatsapp: true }))
  it('una sin atender y después "volver a llamar" → atendió, la racha empieza de nuevo', () =>
    expect(enQueLlamada([i('call', 1), i('call', 2, 'volver_a_llamar')])).toMatchObject({ llamadas: 2, sinAtender: 0, ultimoResultado: 'volver_a_llamar' }))
  it('atendió y después una sin atender → 1', () => expect(enQueLlamada([i('call', 1, 'agendo'), i('call', 2)])).toMatchObject({ sinAtender: 1, ultimoResultado: 'no_atendio' }))
  it('las anuladas no cuentan', () => expect(enQueLlamada([i('call', 1), i('call', 2, 'no_atendio', '2026-12-01T14:00:00Z')])).toMatchObject({ llamadas: 1, sinAtender: 1 }))
  it('el orden lo da cuándo ocurrió, no cómo llegan', () => expect(enQueLlamada([i('call', 5), i('call', 1, 'agendo')])).toMatchObject({ sinAtender: 1, ultimoResultado: 'no_atendio' }))
  it('anterior al registro viaja en el dato', () => expect(enQueLlamada([], true).anteriorAlRegistro).toBe(true))
})

describe('textoLlamadas (D3)', () => {
  const t = (e: Partial<ReturnType<typeof enQueLlamada>>) => textoLlamadas({ llamadas: 0, sinAtender: 0, whatsapp: false, ultimoResultado: null, anteriorAlRegistro: false, ...e })
  it('sin llamar', () => expect(t({})).toEqual({ corto: 'Sin llamar', largo: 'Todavía no se la llamó', puntos: 0, whatsapp: false }))
  it('1 a 3', () => {
    expect(t({ llamadas: 1, sinAtender: 1 })).toEqual({ corto: '1 de 3', largo: '1 de 3 llamadas sin atender', puntos: 1, whatsapp: false })
    expect(t({ llamadas: 3, sinAtender: 3 }).corto).toBe('3 de 3')
  })
  it('más de 3', () => expect(t({ llamadas: 4, sinAtender: 4 })).toEqual({ corto: '4 llamadas', largo: '4 llamadas sin atender', puntos: 3, whatsapp: false }))
  it('WhatsApp', () => {
    expect(t({ llamadas: 3, sinAtender: 3, whatsapp: true })).toEqual({ corto: 'WhatsApp', largo: '3 llamadas sin atender y WhatsApp enviado', puntos: 3, whatsapp: true })
    expect(t({ llamadas: 1, sinAtender: 1, whatsapp: true }).largo).toBe('1 llamada sin atender y WhatsApp enviado')
    expect(t({ whatsapp: true }).largo).toBe('WhatsApp enviado, sin llamadas')
  })
  it('WhatsApp después de una llamada atendida', () =>
    expect(t({ llamadas: 1, whatsapp: true, ultimoResultado: 'volver_a_llamar' })).toEqual({ corto: 'WhatsApp', largo: 'WhatsApp enviado después de la última llamada (Volver a llamar)', puntos: 0, whatsapp: true }))
  it('atendió: dice el resultado real, no "Atendió" (número equivocado no es atender)', () => {
    expect(t({ llamadas: 2, ultimoResultado: 'numero_equivocado' })).toEqual({ corto: 'Número equivocado', largo: 'Última llamada: Número equivocado', puntos: 0, whatsapp: false })
    expect(t({ llamadas: 1, ultimoResultado: 'agendo' }).corto).toBe('Agendó')
  })
  it('anterior al registro y sin intentos: "Sin registro", nunca "Sin llamar"', () => {
    expect(t({ anteriorAlRegistro: true }).corto).toBe('Sin registro')
    expect(t({ anteriorAlRegistro: true, llamadas: 1, sinAtender: 1 }).corto).toBe('1 de 3')
  })
})
