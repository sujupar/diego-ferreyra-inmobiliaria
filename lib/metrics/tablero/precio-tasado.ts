/**
 * Precio tasado promedio por semana (change crm-un-proceso-por-recorrido, D8).
 *
 * Sale de las tasaciones ATADAS A UN PROCESO (`deals.appraisal_id`): como desde la
 * unificación cada persona tiene un solo proceso que va de la solicitud a la tasación,
 * el valor que carga el tasador queda en el mismo recorrido y se puede promediar.
 * La fecha es la de la tasación (cuando se cargó el valor), en hora de Buenos Aires.
 *
 * Puro: la carga vive en `servidor.ts`.
 */
import type { Rango } from '../panel/rango'

export interface FilaTasacion {
  /** ISO de `appraisals.created_at`. */
  creada: string
  /** `valuation_result.finalValue`. */
  valor: number | null
  /** `valuation_result.currency`. */
  moneda: string | null
}

export interface SemanaTasada {
  /** Lunes de la semana, 'YYYY-MM-DD'. */
  semana: string
  cantidad: number
  promedioUsd: number
  minimoUsd: number
  maximoUsd: number
}

export interface PrecioTasado {
  semanas: SemanaTasada[]
  total: { cantidad: number; promedioUsd: number | null }
  /** Tasaciones del período que no entran al promedio: sin valor o en otra moneda. */
  fuera: number
}

/** Día de Buenos Aires ('YYYY-MM-DD') de un instante. */
export function diaAR(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso))
}

/** El lunes de la semana de un día 'YYYY-MM-DD'. */
export function lunesDe(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`)
  const atras = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - atras)
  return d.toISOString().slice(0, 10)
}

export function precioTasadoPorSemana(filas: FilaTasacion[], r: Rango): PrecioTasado {
  const grupos = new Map<string, number[]>()
  let fuera = 0
  for (const f of filas) {
    const dia = diaAR(f.creada)
    if (dia < r.desde || dia > r.hasta) continue
    if (f.valor == null || !Number.isFinite(f.valor) || f.valor <= 0 || (f.moneda ?? 'USD') !== 'USD') { fuera++; continue }
    const s = lunesDe(dia)
    grupos.set(s, [...(grupos.get(s) ?? []), f.valor])
  }
  const prom = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const semanas = [...grupos.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([semana, v]) => ({ semana, cantidad: v.length, promedioUsd: prom(v), minimoUsd: Math.min(...v), maximoUsd: Math.max(...v) }))
  const todos = [...grupos.values()].flat()
  return { semanas, total: { cantidad: todos.length, promedioUsd: todos.length ? prom(todos) : null }, fuera }
}
