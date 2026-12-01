// Las fechas del envío manual del reporte del embudo (reportes-envio-permiso, D2). Puro.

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
