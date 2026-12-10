/**
 * BRIDGE publicación → routing de consultas. Registra el aviso publicado en
 * portal_property_map (external_code + external_url + dirección/título para el
 * fallback fuzzy + quién recibe las consultas). Así, cuando llega una consulta
 * de ESE aviso, el matcher la rutea a la persona correcta.
 *
 * Modo AGREGAR (portales-ficha-manda, 2026-12-10): ya NO borra la fila del aviso
 * anterior. Antes, cada republicación (plan B de ML, cambio de tipo, volver de
 * vendida) borraba la fila y la recreaba con el CAPTADOR, perdiendo a quien
 * MUESTRA la propiedad (PR #68, otra comisión) y dejando huérfanas las
 * consultas que siguieran llegando del aviso viejo.
 *  - Dedup por (portal, external_code), que es índice único.
 *  - La fila nueva hereda `assigned_to` de la fila del aviso anterior
 *    (`idAnterior`); solo sin fila anterior usa `property.assigned_to`.
 *
 * `notes = "property:<id>"` marca las filas creadas por la plataforma.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'

type PropertyRow = Database['public']['Tables']['properties']['Row']

// portal_property_map es del sistema de consultas y no está en database.types:
// el cliente tipado no acepta su nombre, de ahí la vista "suelta".
type Resultado<T> = Promise<{ data: T | null; error: { message: string } | null }>
type LooseQuery = {
  select: (cols: string) => LooseQuery
  insert: (row: Record<string, unknown>) => Resultado<unknown>
  update: (row: Record<string, unknown>) => LooseQuery
  eq: (column: string, value: unknown) => LooseQuery
  maybeSingle: () => Resultado<Record<string, unknown>>
} & Resultado<unknown>

export async function syncPortalPropertyMap(
  supabase: SupabaseClient<Database>,
  portal: 'mercadolibre' | 'argenprop',
  property: Pick<PropertyRow, 'id' | 'address' | 'neighborhood' | 'title' | 'assigned_to'>,
  externalId: string,
  externalUrl: string,
  opts: { idAnterior?: string | null } = {},
): Promise<void> {
  const noteKey = `property:${property.id}`
  const db = supabase as unknown as { from: (table: string) => LooseQuery }

  let quienRecibe: string | null = property.assigned_to
  if (opts.idAnterior && opts.idAnterior !== externalId) {
    const { data: anterior } = await db.from('portal_property_map').select('assigned_to')
      .eq('portal', portal).eq('external_code', opts.idAnterior).maybeSingle()
    if (anterior && typeof anterior.assigned_to === 'string') quienRecibe = anterior.assigned_to
  }

  const fila = {
    portal,
    external_code: externalId,
    external_url: externalUrl,
    address: property.address,
    neighborhood: property.neighborhood,
    title: property.title ?? property.address,
    property_id: property.id,
    active: true,
  }
  const { data: existente } = await db.from('portal_property_map').select('id, assigned_to')
    .eq('portal', portal).eq('external_code', externalId).maybeSingle()
  if (existente) {
    // Ya registrado (reintento, o conectado a mano): se actualiza sin pisar a quien recibe.
    const { error } = await db.from('portal_property_map').update(fila).eq('id', existente.id)
    if (error) throw new Error(`mapa de avisos: ${error.message}`)
    return
  }
  const { error } = await db.from('portal_property_map').insert({ ...fila, assigned_to: quienRecibe, notes: noteKey })
  if (error) throw new Error(`mapa de avisos: ${error.message}`)
}
