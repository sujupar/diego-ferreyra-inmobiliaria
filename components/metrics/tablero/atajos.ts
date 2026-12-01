// Los atajos de período del Tablero y de la pantalla de la coordinación (crm-llamadas-coordinacion).
import type { Atajo } from '@/lib/metrics/panel/rango'

export const ATAJOS: { key: Atajo | 'personalizado'; label: string }[] = [
  { key: 'este_mes', label: 'Este mes' },
  { key: 'mes_pasado', label: 'Mes pasado' },
  { key: 'esta_semana', label: 'Esta semana' },
  { key: 'semana_pasada', label: 'Semana pasada' },
  { key: 'ultimos_30', label: 'Últimos 30 días' },
  { key: 'trimestre', label: 'Trimestre' },
  { key: 'anio', label: 'Año' },
  { key: 'personalizado', label: 'Fechas…' },
]
