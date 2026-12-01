/**
 * La sección "Llamadas a las solicitudes" sola (crm-llamadas-coordinacion, D2). SOLO servidor.
 * Lee lo mismo que el Tablero para esa sección (`cargarPersonas` + los intentos) y nada más:
 * ni Meta, ni visitas, ni dólar, ni ventas ni gastos. Devuelve SOLO `SeccionLlamadas`
 * (agregados): `cargarPersonas` trae nombres, emails y teléfonos con service role, y nada de
 * eso sale de acá (auditoría 4).
 */
import 'server-only'
import { cargarPersonas, db, todas } from '../panel/servidor'
import type { Rango } from '../panel/rango'
import { seccionLlamadas, type SeccionLlamadas } from './llamadas'

export async function seccionLlamadasDelPeriodo(rango: Rango): Promise<SeccionLlamadas> {
  const sb = db()
  try {
    const { personas, deals } = await cargarPersonas(sb)
    return await seccionLlamadas(sb, todas, personas, deals, rango)
  } catch (e) {
    // Igual que en el Tablero: la sección dice "No se pudo cargar" con "Reintentar".
    console.error('[metrics/llamadas] falló la carga:', e instanceof Error ? e.message : e)
    return { ok: false }
  }
}
