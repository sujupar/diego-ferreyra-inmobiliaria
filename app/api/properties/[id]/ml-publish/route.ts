import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAuth } from '@/lib/auth/require-role'
import { initPortals, getAdapter } from '@/lib/portals'
import { MercadoLibreAdapter } from '@/lib/portals/mercadolibre/adapter'
import { mensajeYDetalle } from '@/lib/portals/types'
import type { Database } from '@/types/database.types'
import { puedeDifundir } from '@/lib/properties/difusion-access-server'
import { syncPortalPropertyMap } from '@/lib/portals/mapa-avisos'
import { fichaConBorrador, parcheFichaAlPublicar } from '@/lib/portals/borrador-texto'
import { bloqueoPorEstado, metadataTrasPublicar } from '@/lib/portals/tras-publicar'
import { fusionarMetadata } from '@/lib/portals/sincronizar-portal'

/**
 * Una acción MANUAL sobre el aviso toma el control: se borran las marcas de lo
 * que hizo la plataforma por el estado comercial (así una pausa manual no se
 * reactiva sola al volver a Disponible). Relee la metadata y fusiona.
 */
async function quitarMarcasDeEstado(supabase: ReturnType<typeof getAdmin>, propertyId: string): Promise<Record<string, unknown>> {
  const { data } = await supabase.from('property_listings').select('metadata')
    .eq('property_id', propertyId).eq('portal', 'mercadolibre').maybeSingle()
  return fusionarMetadata(data?.metadata, { quitar: ['pausado_por_estado', 'cerrado_por_estado', 'estado_fallido'] })
}

function getAdmin() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )
}

async function authorize(propertyId: string, userId: string, role: string) {
  // La política vive en `lib/properties/difusion-access.ts`, en UNA tabla.
  // Antes cada archivo tenía su copia de "si sos asesor, solo las tuyas" y
  // cambiarla significaba editar veinte archivos sin olvidarse ninguno.
  return puedeDifundir(propertyId, userId, role, 'difundir')
}

/**
 * POST → publica la propiedad en MercadoLibre desde el wizard.
 *
 * Lee la propiedad fresca, construye el payload con propertyToMlPayload, llama
 * a adapter.publish, persiste en property_listings y audita en
 * property_publish_events.
 *
 * NO pausa automáticamente. La propiedad queda en el estado que ML le asigne
 * (typicamente `not_yet_active` → `active` después de la validación interna).
 * Si el usuario quiere pausarla después, el wizard tiene su propio botón.
 */
export async function POST(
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
    // Una propiedad reservada, vendida o dada de baja no se publica activa.
    const bloqueo = bloqueoPorEstado(property)
    if (bloqueo) return NextResponse.json({ error: bloqueo }, { status: 409 })

    await initPortals(true)
    const ml = getAdapter('mercadolibre')
    if (!ml?.enabled) {
      return NextResponse.json(
        {
          error:
            'MercadoLibre no está conectado. Andá a Settings → Portales y completá el OAuth.',
        },
        { status: 412 },
      )
    }

    // Leer el draft de publicación (atributos/medios/listingType) y resolver
    // qué atributos acepta la categoría para filtrar antes de publicar.
    const { data: listingDraft } = await supabase
      .from('property_listings')
      .select('metadata, external_id')
      .eq('property_id', id).eq('portal', 'mercadolibre').maybeSingle()
    const meta = (listingDraft?.metadata ?? {}) as Record<string, unknown>
    // Lo que se publica: el título y el texto del borrador del asistente encima de la ficha.
    const aPublicar = fichaConBorrador(property, meta)
    let allowedAttributeIds: Set<string> | undefined
    try {
      const { resolveCategory } = await import('@/lib/portals/mercadolibre/mapping')
      const { fetchCategoryAttributes } = await import('@/lib/portals/mercadolibre/category-attributes')
      const cat = resolveCategory(property)
      // Sin categoría no se filtra nada acá; propertyToMlPayload corta más
      // adelante con un mensaje claro en vez de publicar en un rubro cualquiera.
      const { required, recommended } = cat
        ? await fetchCategoryAttributes(cat)
        : { required: [], recommended: [] }
      allowedAttributeIds = cat ? new Set([...required, ...recommended].map(a => a.id)) : undefined
    } catch {
      allowedAttributeIds = undefined
    }

    let pubResult: { externalId: string; externalUrl: string; metadata?: Record<string, unknown> }
    try {
      pubResult = await (ml as MercadoLibreAdapter).publish(aPublicar, {
        attributeOverrides: (meta.ml_attributes ?? {}) as Record<string, { value_name?: string; value_id?: string }>,
        mediaChoice: (meta.media_choice as 'video' | 'tour' | 'none') ?? 'none',
        listingType: (meta.listing_type as string) ?? 'free',
        allowedAttributeIds,
      })
    } catch (err) {
      // El asesor recibe `mensaje` (castellano); el detalle crudo de ML queda
      // guardado para diagnosticar, no en su pantalla.
      const { mensaje, paraElLog } = mensajeYDetalle(err)
      await supabase
        .from('property_listings')
        .upsert(
          {
            property_id: id,
            portal: 'mercadolibre',
            status: 'failed',
            last_error: paraElLog,
            attempts: 1,
          },
          { onConflict: 'property_id,portal' },
        )
      await supabase.from('property_publish_events').insert({
        property_id: id,
        portal: 'mercadolibre',
        event_type: 'failed',
        error_message: paraElLog,
        actor: user.profile.full_name ?? user.id,
      })
      return NextResponse.json({ error: mensaje }, { status: 502 })
    }

    // El título y el texto del asistente pasan a la ficha recién ahora (la ficha
    // manda sobre los portales: esto actualiza también el aviso de Argenprop,
    // y el asistente lo avisa antes de publicar).
    const parcheFicha = parcheFichaAlPublicar(property, meta)
    if (Object.keys(parcheFicha).length > 0) {
      const { error: errFicha } = await supabase.from('properties').update(parcheFicha).eq('id', id)
      if (errFicha) console.warn('[ml-publish] no se pudo pasar el título/texto a la ficha', errFicha.message)
    }

    // Metadata sobre una lectura FRESCA: tier REALMENTE usado (el adapter degrada
    // si no hay cupo), needs_picture_check (el worker verifica las fotos cuando
    // el ítem pase a active) e ids_anteriores (las consultas del aviso viejo
    // siguen siendo de esta propiedad).
    const { data: fresca } = await supabase.from('property_listings').select('metadata')
      .eq('property_id', id).eq('portal', 'mercadolibre').maybeSingle()
    const mergedMeta = metadataTrasPublicar(fresca?.metadata ?? meta, {
      portal: 'mercadolibre',
      externalIdAnterior: listingDraft?.external_id ?? null,
      externalIdNuevo: pubResult.externalId,
      listingTypeUsado: pubResult.metadata?.listingTypeUsed as string | undefined,
    })
    await supabase
      .from('property_listings')
      .upsert(
        {
          property_id: id,
          portal: 'mercadolibre',
          status: 'published',
          external_id: pubResult.externalId,
          external_url: pubResult.externalUrl,
          last_published_at: new Date().toISOString(),
          attempts: 1,
          last_error: null,
          metadata: mergedMeta as never,
        },
        { onConflict: 'property_id,portal' },
      )

    await supabase.from('property_publish_events').insert({
      property_id: id,
      portal: 'mercadolibre',
      event_type: 'published',
      payload: { externalId: pubResult.externalId, externalUrl: pubResult.externalUrl },
      actor: user.profile.full_name ?? user.id,
    })

    // BRIDGE publicación → routing de consultas: registrar el aviso en
    // portal_property_map para que las consultas de ESTE aviso (matcheadas por
    // external_code/url) ruteen al asesor de la propiedad. Best-effort: si la tabla
    // del sistema de consultas no existe todavía, no rompemos el publish.
    try {
      await syncPortalPropertyMap(supabase, 'mercadolibre', aPublicar, pubResult.externalId, pubResult.externalUrl,
        { idAnterior: listingDraft?.external_id ?? null })
    } catch (bridgeErr) {
      console.warn('[ml-publish] no se pudo sincronizar portal_property_map', bridgeErr)
    }

    return NextResponse.json({
      ok: true,
      externalId: pubResult.externalId,
      externalUrl: pubResult.externalUrl,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error' },
      { status: 500 },
    )
  }
}

/**
 * PATCH → cambia el estado del aviso ML.
 *   body: { action: 'pause' | 'close' | 'activate' }
 *
 * - 'pause'    → status: paused (reversible, no visible al público)
 * - 'close'    → status: closed (definitivo, NO se puede reactivar)
 * - 'activate' → status: active (volver a publicar tras un pause)
 *
 * Si el item está en not_yet_active, ML rechaza la transición — marcamos
 * `needs_pause_after_active` para que el worker termine el trabajo.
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
    const body = (await req.json().catch(() => ({}))) as { action?: string; force?: boolean }
    const action = body.action
    if (action !== 'pause' && action !== 'close' && action !== 'activate') {
      return NextResponse.json(
        { error: 'action debe ser "pause", "close" o "activate"' },
        { status: 400 },
      )
    }

    const supabase = getAdmin()
    const { data: listing } = await supabase
      .from('property_listings')
      .select('external_id, metadata')
      .eq('property_id', id)
      .eq('portal', 'mercadolibre')
      .maybeSingle()
    if (!listing?.external_id) {
      return NextResponse.json({ error: 'no listing to modify' }, { status: 404 })
    }
    // Reactivar a mano una propiedad reservada/vendida pide confirmación (force).
    if (action === 'activate' && !body.force) {
      const { data: prop } = await supabase.from('properties').select('commercial_status, status').eq('id', id).maybeSingle()
      const bloqueo = prop ? bloqueoPorEstado(prop) : null
      if (bloqueo) return NextResponse.json({ error: bloqueo, code: 'PROPIEDAD_NO_DISPONIBLE' }, { status: 409 })
    }

    await initPortals(true)
    const ml = getAdapter('mercadolibre')
    if (!ml?.enabled) {
      return NextResponse.json({ error: 'ML not connected' }, { status: 412 })
    }
    const adapter = ml as MercadoLibreAdapter

    const newMlStatus = action === 'pause'
      ? 'paused'
      : action === 'close'
        ? 'closed'
        : 'active'

    try {
      if (action === 'pause') await adapter.pause(listing.external_id)
      else if (action === 'close') await adapter.unpublish(listing.external_id)
      else {
        // 'activate' — usamos mlFetch directo porque el adapter no expone activate
        const { mlFetch } = await import('@/lib/portals/mercadolibre/client')
        await mlFetch(`/items/${listing.external_id}`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'active' }),
        })
      }
    } catch (err) {
      // `paraElLog` incluye el texto crudo de ML: el estado 'not_yet_active'
      // aparece ahí, no en el mensaje traducido al castellano.
      const { mensaje, paraElLog } = mensajeYDetalle(err)
      // ML solo permite pausar/cerrar desde 'active'. Si el item está en
      // 'not_yet_active' (validación interna, ~1-2 min), marcamos un flag y el
      // worker pg_cron lo pausa/cierra automáticamente cuando ML lo active.
      if ((action === 'pause' || action === 'close') && /not_yet_active/i.test(paraElLog)) {
        const flag = action === 'pause' ? 'needs_pause_after_active' : 'needs_close_after_active'
        const verbo = action === 'pause' ? 'pausará' : 'cerrará'
        await supabase
          .from('property_listings')
          .update({
            metadata: {
              ...(listing.metadata as Record<string, unknown> ?? {}),
              [flag]: true,
            } as never,
            last_error: `ML está validando el aviso. Se ${verbo} automáticamente cuando se active (1-2 min).`,
          })
          .eq('property_id', id)
          .eq('portal', 'mercadolibre')
        return NextResponse.json({
          ok: true,
          status: 'published',
          needs_retry: true,
          message: `ML está validando el aviso. Se ${verbo} automáticamente en 1-2 minutos.`,
        })
      }
      return NextResponse.json({ error: `${action} falló: ${mensaje}` }, { status: 502 })
    }

    await supabase
      .from('property_listings')
      .update({
        status: newMlStatus,
        last_error: null,
        metadata: (await quitarMarcasDeEstado(supabase, id)) as never,
      })
      .eq('property_id', id)
      .eq('portal', 'mercadolibre')

    await supabase.from('property_publish_events').insert({
      property_id: id,
      portal: 'mercadolibre',
      event_type: action === 'close' ? 'unpublished' : 'updated',
      payload: { action, status: newMlStatus },
      actor: user.profile.full_name ?? user.id,
    })

    return NextResponse.json({ ok: true, status: newMlStatus })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error' },
      { status: 500 },
    )
  }
}

/**
 * DELETE → equivalente a PATCH action='pause' (legacy alias).
 */
export async function DELETE(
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
    const { data: listing } = await supabase
      .from('property_listings')
      .select('external_id, metadata')
      .eq('property_id', id)
      .eq('portal', 'mercadolibre')
      .maybeSingle()
    if (!listing?.external_id) {
      return NextResponse.json({ error: 'no published listing to pause' }, { status: 404 })
    }

    await initPortals(true)
    const ml = getAdapter('mercadolibre')
    if (!ml?.enabled) {
      return NextResponse.json({ error: 'ML not connected' }, { status: 412 })
    }
    let finalDbStatus: 'paused' | 'published' = 'paused'
    let needsRetry = false
    try {
      // ml.pause hace status: paused. Si el item está en not_yet_active,
      // ML responde 400 — manejamos abajo.
      const adapter = ml as MercadoLibreAdapter
      await adapter.pause(listing.external_id)
    } catch (err) {
      // El estado crudo de ML ('not_yet_active') está en `paraElLog`, no en la
      // traducción al castellano que ve el asesor.
      const { mensaje, paraElLog } = mensajeYDetalle(err)
      if (/not_yet_active/i.test(paraElLog)) {
        // No es un error fatal — el worker termina el job cuando ML active el item.
        finalDbStatus = 'published' // sigue público hasta que el worker lo pause
        needsRetry = true
      } else {
        return NextResponse.json({ error: 'pause falló: ' + mensaje }, { status: 502 })
      }
    }

    const sinMarcas = await quitarMarcasDeEstado(supabase, id)
    const newMetadata = needsRetry ? { ...sinMarcas, needs_pause_after_active: true } : sinMarcas

    await supabase
      .from('property_listings')
      .update({
        status: finalDbStatus,
        metadata: newMetadata as never,
      })
      .eq('property_id', id)
      .eq('portal', 'mercadolibre')

    await supabase.from('property_publish_events').insert({
      property_id: id,
      portal: 'mercadolibre',
      event_type: needsRetry ? 'retried' : 'unpublished',
      payload: { action: 'pause', status: finalDbStatus, needs_retry: needsRetry },
      actor: user.profile.full_name ?? user.id,
    })

    return NextResponse.json({
      ok: true,
      status: finalDbStatus,
      needs_retry: needsRetry,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error' },
      { status: 500 },
    )
  }
}
