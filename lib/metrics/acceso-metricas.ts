/**
 * Qué ve cada rol en Métricas (crm-llamadas-coordinacion, D1). Puro. La página y la ruta
 * `/api/metrics/llamadas` deciden con esto; el menú es solo comodidad.
 * - `completa`: el Tablero y las pestañas de siempre (`metrics.view`: admin y dueño).
 * - `llamadas`: solo la sección "Llamadas a las solicitudes" (la coordinación).
 * - `null`: nada; la página manda al Inicio y la ruta responde 403.
 */
import { hasPermission, ROLE_PERMISSIONS } from '@/lib/auth/roles'
import type { Role } from '@/types/auth.types'

export type VistaMetricas = 'completa' | 'llamadas' | null

export function vistaDeMetricas(rol: string | null | undefined): VistaMetricas {
  if (!rol || !(rol in ROLE_PERMISSIONS)) return null
  if (hasPermission(rol as Role, 'metrics.view')) return 'completa'
  return rol === 'coordinador' ? 'llamadas' : null
}

export const puedeVerLlamadas = (rol: string | null | undefined) => vistaDeMetricas(rol) !== null
