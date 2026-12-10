/**
 * Reserva con vencimiento de un listing (RPC `reclamar_sync_listing` /
 * `liberar_sync_listing`, migración 20261111000002). La toman TODOS los que
 * escriben en un aviso publicado — el worker, "Editar datos del aviso", la
 * sincronización de precio/tipo — para que dos no lo toquen a la vez. Vence
 * a los 3 minutos: un corte de Netlify no lo traba para siempre.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'
import { limiteReclamo } from './sincronizar-portal'

export type ConReserva<T> = { ocupado: true } | { ocupado: false; valor: T }

export async function conReservaListing<T>(
  supabase: SupabaseClient<Database>,
  listingId: string,
  trabajo: () => Promise<T>,
): Promise<ConReserva<T>> {
  const token = crypto.randomUUID()
  const { data, error } = await supabase.rpc('reclamar_sync_listing', {
    p_listing: listingId, p_token: token, p_limite: limiteReclamo(new Date()),
  })
  if (error) throw new Error(`No se pudo reservar el aviso: ${error.message}`)
  if (data !== true) return { ocupado: true }
  try {
    return { ocupado: false, valor: await trabajo() }
  } finally {
    const { error: e } = await supabase.rpc('liberar_sync_listing', { p_listing: listingId, p_token: token })
    if (e) console.warn('[reserva-listing] no se pudo liberar la reserva (vence sola en 3 min)', e.message)
  }
}
