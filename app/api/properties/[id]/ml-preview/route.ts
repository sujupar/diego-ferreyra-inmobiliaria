import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAuth } from '@/lib/auth/require-role'
import { propertyToMlPayload, resolveCategory, mensajeSinCategoria } from '@/lib/portals/mercadolibre/mapping'
import { reordenarSinPerder } from '@/lib/portals/photo-reorder'
import { fetchCategoryAttributes } from '@/lib/portals/mercadolibre/category-attributes'
import { validateCommon } from '@/lib/portals/validation'
import type { Database } from '@/types/database.types'
import { puedeDifundir } from '@/lib/properties/difusion-access-server'
import { fichaConBorrador, parcheBorrador } from '@/lib/portals/borrador-texto'

type PropertyRow = Database['public']['Tables']['properties']['Row']

function getAdmin() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}

/**
 * Sanitiza una URL de media (video/tour) antes de persistir. Estas URLs se
 * renderizan como <iframe src> en la landing pública (app/p/[slug]); sin este
 * chequeo, un `javascript:`/`data:text/html` queda como XSS almacenado. Solo se
 * acepta https://; cualquier otra cosa (incluido string vacío) se guarda como null.
 */
function sanitizeHttpsUrl(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = v.trim()
  if (!s || s.length > 2000) return null
  if (!/^https:\/\//i.test(s)) return null
  return s
}

async function authorize(propertyId: string, userId: string, role: string) {
  // La política vive en `lib/properties/difusion-access.ts`, en UNA tabla.
  // Antes cada archivo tenía su copia de "si sos asesor, solo las tuyas" y
  // cambiarla significaba editar veinte archivos sin olvidarse ninguno.
  return puedeDifundir(propertyId, userId, role, 'difundir')
}

/**
 * Construye el payload de ML + validación, usando el draft guardado en
 * property_listings.metadata (atributos/medios/listingType) y filtrando los
 * atributos contra el schema dinámico de la categoría.
 */
async function buildPayloadAndValidation(
  supabase: ReturnType<typeof getAdmin>,
  propertyId: string,
  propertyGuardada: PropertyRow,
) {
  if (propertyGuardada.latitude == null || propertyGuardada.longitude == null) {
    return {
      payload: null,
      validation: {
        ok: false,
        errors: ['Falta geolocalización (lat/lng) — confirmá el pin en el mapa'],
        warnings: [] as string[],
      },
    }
  }
  const { data: listing } = await supabase
    .from('property_listings').select('metadata')
    .eq('property_id', propertyId).eq('portal', 'mercadolibre').maybeSingle()
  const meta = (listing?.metadata ?? {}) as Record<string, unknown>
  // Lo que se va a publicar: el título y el texto del borrador encima de la ficha.
  const property = fichaConBorrador(propertyGuardada, meta)

  let allowedAttributeIds: Set<string> | undefined
  try {
    const cat = resolveCategory(property)
    if (!cat) throw new Error(mensajeSinCategoria(property))
    const { required, recommended } = await fetchCategoryAttributes(cat)
    allowedAttributeIds = new Set([...required, ...recommended].map(a => a.id))
  } catch {
    allowedAttributeIds = undefined // si ML falla, no filtramos
  }

  const payload = propertyToMlPayload(property, {
    attributeOverrides: (meta.ml_attributes ?? {}) as Record<string, { value_name?: string; value_id?: string }>,
    mediaChoice: (meta.media_choice as 'video' | 'tour' | 'none') ?? 'none',
    listingType: (meta.listing_type as string) ?? 'free',
    allowedAttributeIds,
  })
  const validation = validateCommon(property)
  if (!property.description || property.description.length < 100) {
    validation.errors.push('ML requiere descripción ≥ 100 caracteres')
    validation.ok = false
  }
  return { payload, validation }
}

/**
 * GET → { property, payload, validation, listing, draft } para el wizard de ML.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    if (!(await authorize(id, user.id, user.profile.role))) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    const supabase = getAdmin()
    const { data: property, error } = await supabase
      .from('properties')
      .select('*')
      .eq('id', id)
      .single()
    if (error || !property) {
      return NextResponse.json({ error: 'property not found' }, { status: 404 })
    }

    const { data: listing } = await supabase
      .from('property_listings')
      .select('status, external_id, external_url, last_published_at, last_error, metadata')
      .eq('property_id', id)
      .eq('portal', 'mercadolibre')
      .maybeSingle()

    const { payload, validation } = await buildPayloadAndValidation(supabase, id, property)

    return NextResponse.json({
      property,
      payload,
      validation,
      listing: listing ?? null,
      draft: (listing?.metadata ?? {}) as Record<string, unknown>,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error' },
      { status: 500 },
    )
  }
}

/**
 * PATCH → actualiza campos editables de la propiedad + el draft de publicación.
 * Propiedad: title, description, photos, asking_price, video_url, tour_3d_url, latitude, longitude.
 * Draft (property_listings.metadata): ml_attributes, media_choice, listing_type.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth()
    const { id } = await params
    if (!(await authorize(id, user.id, user.profile.role))) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    const body = (await req.json()) as {
      title?: string
      description?: string
      photos?: string[]
      asking_price?: number
      videoUrl?: string | null
      tour3dUrl?: string | null
      latitude?: number
      longitude?: number
      address?: string
      geoConfidence?: 'high' | 'medium' | 'low' | 'manual'
      mlAttributes?: Record<string, { value_name?: string; value_id?: string }>
      mediaChoice?: 'video' | 'tour' | 'none'
      listingType?: string
    }

    const supabase = getAdmin()

    // 1) Campos de la propiedad. El título y el texto NO van a la ficha acá: quedan
    //    en el borrador y pasan a la ficha al publicar (borrador-texto.ts). Con la
    //    ficha mandando sobre los portales, escribirlos en cada "Siguiente"
    //    cambiaría el aviso del otro portal con un texto a medio escribir.
    const update: Record<string, unknown> = {}
    if (Array.isArray(body.photos)) {
      // El wizard elige ORDEN, nunca el conjunto: reordenamos contra las fotos
      // actuales sin perder ni inyectar. Acá vivía un slice(0, 12) que dejaba
      // la propiedad con 12 fotos PARA SIEMPRE (en todos los portales, la
      // landing y Meta) con solo pasar por este wizard. El límite del aviso se
      // aplica al armar el payload (ML_MAX_FOTOS_AVISO), no acá.
      const { data: actual, error: errFotos } = await supabase
        .from('properties').select('photos').eq('id', id).maybeSingle()
      // Si la lectura falla, ABORTAR — jamás seguir con base vacía: con
      // actual=null, reordenarSinPerder([], enviadas) da [] (anti-inyección) y
      // el UPDATE persistiría CERO fotos en silencio. Hallazgo del review
      // adversarial 2026-08-06.
      if (errFotos || !actual) {
        return NextResponse.json(
          { error: 'No se pudieron leer las fotos actuales de la propiedad. Probá guardar de nuevo.' },
          { status: 500 },
        )
      }
      const enviadas = body.photos
        .filter((p): p is string => typeof p === 'string' && p.length > 0 && p.length < 2000)
        .filter(p => /^https?:\/\//i.test(p))
      update.photos = reordenarSinPerder((actual.photos as string[] | null) ?? [], enviadas)
    }
    // El precio NO se toca desde el wizard de portales, a propósito: el wizard
    // lo lee al abrirse y lo reenviaba en cada guardado, así que si alguien
    // bajaba el precio en la ficha mientras el wizard estaba abierto, avanzar
    // un paso lo revertía en silencio — y sin pasar por el freno de
    // /details. El precio se edita en la ficha y nada más.
    // XSS almacenado: estas URLs van a <iframe src> en la landing pública → exigir https://
    if (body.videoUrl !== undefined) update.video_url = sanitizeHttpsUrl(body.videoUrl)
    if (body.tour3dUrl !== undefined) update.tour_3d_url = sanitizeHttpsUrl(body.tour3dUrl)
    if (typeof body.latitude === 'number') update.latitude = body.latitude
    if (typeof body.longitude === 'number') update.longitude = body.longitude
    if (typeof body.address === 'string' && body.address.trim().length >= 4) update.address = body.address.trim().slice(0, 300)
    if (typeof body.geoConfidence === 'string') { update.geo_confidence = body.geoConfidence; update.geocoded_at = new Date().toISOString() }

    let property: PropertyRow | null = null
    if (Object.keys(update).length > 0) {
      const { data, error } = await supabase.from('properties').update(update).eq('id', id).select().single()
      if (error || !data) return NextResponse.json({ error: error?.message ?? 'update failed' }, { status: 500 })
      property = data
    } else {
      const { data } = await supabase.from('properties').select('*').eq('id', id).single()
      property = data
    }
    if (!property) return NextResponse.json({ error: 'property not found' }, { status: 404 })

    // 2) Draft de publicación en property_listings.metadata
    const draftPatch: Record<string, unknown> = { ...parcheBorrador(body) }
    if (body.mlAttributes) draftPatch.ml_attributes = body.mlAttributes
    if (body.mediaChoice) draftPatch.media_choice = body.mediaChoice
    if (body.listingType) draftPatch.listing_type = body.listingType
    if (Object.keys(draftPatch).length > 0) {
      const { data: existing } = await supabase
        .from('property_listings').select('metadata')
        .eq('property_id', id).eq('portal', 'mercadolibre').maybeSingle()
      const mergedMeta = { ...((existing?.metadata as Record<string, unknown>) ?? {}), ...draftPatch }
      const row: Record<string, unknown> = { property_id: id, portal: 'mercadolibre', metadata: mergedMeta }
      // CRÍTICO: el draft del wizard usa status 'draft', NO 'pending'. Una fila
      // 'pending' con next_attempt_at = NOW() (default) la levanta el worker
      // pg_cron y publicaría el aviso a medio configurar (mientras el asesor está
      // en el paso 2 de 6). El publish real (POST /ml-publish) la pasa a 'published'.
      if (!existing) row.status = 'draft'
      await supabase.from('property_listings').upsert(row as never, { onConflict: 'property_id,portal' })
    }

    // 3) Recalcular payload + validation con el draft completo
    const { payload, validation } = await buildPayloadAndValidation(supabase, id, property)
    return NextResponse.json({ property, payload, validation })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error' },
      { status: 500 },
    )
  }
}
