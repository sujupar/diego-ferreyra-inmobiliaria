import type { OlaVista } from './tipos'

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** Una ola "crece" si 2 o más cuentas distintas se sumaron en los últimos 3 días. */
export function creciendo(o: OlaVista): boolean {
  return o.cuentas_ultimos_3_dias >= 2
}

/** "24 nov" en hora de Buenos Aires (estable en cualquier servidor o navegador). */
function diaMes(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return ''
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'numeric',
  }).formatToParts(d)
  const dia = partes.find((p) => p.type === 'day')?.value
  const mes = Number(partes.find((p) => p.type === 'month')?.value)
  if (!dia || !MESES[mes - 1]) return ''
  return `${Number(dia)} ${MESES[mes - 1]}`
}

export function textoCuentas(o: OlaVista): string {
  const base = `${o.cuentas} ${o.cuentas === 1 ? 'cuenta' : 'cuentas'}`
  const desde = diaMes(o.primera_vez)
  return desde ? `${base} · desde el ${desde}` : base
}
