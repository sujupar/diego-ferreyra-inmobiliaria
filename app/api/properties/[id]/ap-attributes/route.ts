import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAuth } from '@/lib/auth/require-role'
import { getApSchema, derivedPrefill, type AttributeOverride } from '@/lib/portals/argenprop/field-schema'
import type { Database } from '@/types/database.types'
import { valoresApDeFicha } from '@/lib/portals/datos-de-ficha'
import { puedeDifundir } from '@/lib/properties/difusion-access-server'

function getAdmin() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

/** GET → schema estático de Argenprop + valores prellenos (propiedad + draft). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth()
    if (user.profile.role === 'abogado') return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    const { id } = await params
    const supabase = getAdmin()

    const { data: property } = await supabase.from('properties').select('*').eq('id', id).maybeSingle()
    if (!property) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    // Se pasa la propiedad YA leída: sin esto se consultaría dos veces por request.
    if (!(await puedeDifundir(id, user.id, user.profile.role, 'difundir', property))) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }

    const schema = getApSchema(property)

    const { data: listing } = await supabase
      .from('property_listings')
      .select('metadata')
      .eq('property_id', id).eq('portal', 'argenprop').maybeSingle()
    const meta = (listing?.metadata ?? {}) as Record<string, unknown>
    const saved = (meta.ap_attributes ?? {}) as Record<string, AttributeOverride>

    // columnas de la propiedad < lo cargado en la VISITA (portal_data.ap) < borrador del wizard.
    const deLaVisita = ((property.portal_data ?? {}) as { ap?: Record<string, AttributeOverride> }).ap ?? {}
    // Lo que sale de la ficha va al final: al publicar, la ficha manda sobre el borrador.
    const deFicha = valoresApDeFicha(property) as Record<string, AttributeOverride>
    const prefill: Record<string, AttributeOverride> = { ...derivedPrefill(property), ...deLaVisita, ...saved, ...deFicha }

    return NextResponse.json({
      categoryId: schema.categoryId,
      required: schema.required,
      recommended: schema.recommended,
      prefill,
      /** Ids que maneja la ficha: el paso Campos los muestra de solo lectura. */
      deFicha: Object.keys(deFicha),
      // Tier diferido: una sola opción "Estándar" para mantener la UI idéntica a ML.
      listingTypes: [{ id: 'estandar', label: 'Estándar' }],
      listingTypeSelected: (meta.listing_type as string) ?? 'estandar',
      mediaChoice: (meta.media_choice as string) ?? 'none',
    })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error' }, { status: 500 })
  }
}
