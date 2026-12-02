// Las fechas del envío manual del reporte del embudo (reportes-envio-permiso, D2). Puro: lo
// usa también el botón, en el navegador.
import { hoyArgentina, sumarDias } from '@/lib/metrics/panel/rango'

const FECHA = /^\d{4}-\d{2}-\d{2}$/
/** Tope del período: más que eso es una lectura enorme a Meta para un email (auditoría 5). */
const MAX_DIAS = 400

/** AAAA-MM-DD de un día que existe (`2026-02-31` no pasa). */
function esFecha(x: unknown): x is string {
  if (typeof x !== 'string' || !FECHA.test(x)) return false
  const d = new Date(`${x}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === x
}

/** Las fechas del cuerpo: ninguna, solo `dateFrom` (día único) o las dos en orden y dentro del tope. */
export function fechasDelPedido(dateFrom: unknown, dateTo: unknown): { from?: string; to?: string } | null {
  if (dateFrom === undefined && dateTo === undefined) return {}
  if (!esFecha(dateFrom)) return null
  const to = dateTo === undefined ? dateFrom : dateTo
  if (!esFecha(to) || dateFrom > to) return null
  const dias = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${dateFrom}T00:00:00Z`)) / 86_400_000
  return dias > MAX_DIAS ? null : { from: dateFrom, to }
}

export type VarianteBoton = 'daily' | 'weekly' | 'monthly'

/**
 * El período de cada botón, en hora de Argentina (huecos-accesos-y-reporte, D3). Con la hora
 * UTC, entre las 21 y las 24 "ayer" daba hoy. Diario: ayer; semanal: 7 días que terminan ayer;
 * mensual: 30 días que terminan ayer.
 */
export function rangoDelBoton(v: VarianteBoton, ahora: Date): { dateFrom: string; dateTo: string } {
  const ayer = sumarDias(hoyArgentina(ahora), -1)
  const dias = v === 'daily' ? 1 : v === 'weekly' ? 7 : 30
  return { dateFrom: sumarDias(ayer, -(dias - 1)), dateTo: ayer }
}
