import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAuth } from '@/lib/auth/require-role'
import { initPortals, getAdapter } from '@/lib/portals'
import { ArgenpropAdapter } from '@/lib/portals/argenprop/adapter'
import { mensajeYDetalle } from '@/lib/portals/types'
import type { Database } from '@/types/database.types'
import { puedeDifundir } from '@/lib/properties/difusion-access-server'
import { syncPortalPropertyMap } from '@/lib/portals/mapa-avisos'
import { fichaConBorrador, parcheFichaAlPublicar } from '@/lib/portals/borrador-texto'
import { bloqueoPorEstado, metadataTrasPublicar } from '@/lib/portals/tras-publicar'
import { fusionarMetadata } from '@/lib/portals/sincronizar-portal'

function getAdmin() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

async function authorize(propertyId: string, userId: string, role: string) {
  // La política vive en `lib/properties/difusion-access.ts`, en UNA tabla.
  // Antes cada archivo tenía su copia de "si sos asesor, solo las tuyas" y
  // cambiarla significaba editar veinte archivos sin olvidarse ninguno.
  return puedeDifundir(propertyId, userId, role, 'difundir')
}

/** POST → publica la propiedad en Argenprop (síncrono). */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth()
    const { id } = await params
    if (!(await authorize(id, user.id, user.profile.role))) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    const supabase = getAdmin()
    const { data: property, error } = await supabase.from('properties').select('*').eq('id', id).single()
    if (error || !property) return NextResponse.json({ error: 'property not found' }, { status: 404 })
    // Una propiedad reservada, vendida o dada de baja no se publica activa.
    const bloqueo = bloqueoPorEstado(property)
    if (bloqueo) return NextResponse.json({ error: bloqueo }, { status: 409 })

    await initPortals(true)
    const ap = getAdapter('argenprop')
    if (!ap?.enabled) {
      return NextResponse.json(
        { error: 'Argenprop no está conectado. Faltan las env vars ARGENPROP_* en el entorno.' },
        { status: 412 },
      )
    }

    const { data: listingDraft } = await supabase
      .from('property_listings').select('metadata, external_id')
      .eq('property_id', id).eq('portal', 'argenprop').maybeSingle()
    const meta = (listingDraft?.metadata ?? {}) as Record<string, unknown>
    // Lo que se publica: el título y el texto del borrador del asistente encima de la ficha.
    const aPublicar = fichaConBorrador(property, meta)
    const avisoIdAnterior = meta.aviso_id != null ? String(meta.aviso_id) : null

    let pub: { externalId: string; externalUrl: string; metadata?: Record<string, unknown> }
    try {
      pub = await (ap as ArgenpropAdapter).publish(aPublicar, {
        attributeOverrides: (meta.ap_attributes ?? {}) as Record<string, { value_name?: string; value_id?: string }>,
        ...(typeof meta.codigo === 'string' && meta.codigo ? { codigo: meta.codigo } : {}),
      })
    } catch (err) {
      // Igual que ML: la persona ve `mensaje` (castellano); en la base queda
      // también el detalle crudo, separado, para diagnosticar.
      const { mensaje, paraElLog } = mensajeYDetalle(err)
      await supabase.from('property_listings').upsert(
        { property_id: id, portal: 'argenprop', status: 'failed', last_error: paraElLog, attempts: 1 },
        { onConflict: 'property_id,portal' },
      )
      await supabase.from('property_publish_events').insert({
        property_id: id, portal: 'argenprop', event_type: 'failed', error_message: paraElLog,
        actor: user.profile.full_name ?? user.id,
      })
      return NextResponse.json({ error: mensaje }, { status: 502 })
    }

    // El título y el texto del asistente pasan a la ficha recién ahora (actualiza también ML).
    const parcheFicha = parcheFichaAlPublicar(property, meta)
    if (Object.keys(parcheFicha).length > 0) {
      const { error: errFicha } = await supabase.from('properties').update(parcheFicha).eq('id', id)
      if (errFicha) console.warn('[ap-publish] no se pudo pasar el título/texto a la ficha', errFicha.message)
    }
    const { data: fresca } = await supabase.from('property_listings').select('metadata')
      .eq('property_id', id).eq('portal', 'argenprop').maybeSingle()
    const mergedMeta = metadataTrasPublicar(fresca?.metadata ?? meta, {
      portal: 'argenprop',
      externalIdAnterior: listingDraft?.external_id ?? null,
      externalIdNuevo: pub.externalId,
      codigo: (pub.metadata?.codigo as string | undefined) ?? pub.externalId,
      avisoId: (pub.metadata?.avisoId as number | undefined) ?? null,
    })
    await supabase.from('property_listings').upsert(
      {
        property_id: id, portal: 'argenprop', status: 'published',
        external_id: pub.externalId, external_url: pub.externalUrl,
        last_published_at: new Date().toISOString(), attempts: 1, last_error: null,
        metadata: mergedMeta as never,
      },
      { onConflict: 'property_id,portal' },
    )
    await supabase.from('property_publish_events').insert({
      property_id: id, portal: 'argenprop', event_type: 'published',
      payload: { externalId: pub.externalId, externalUrl: pub.externalUrl, avisoId: (pub.metadata?.avisoId ?? null) as number | null },
      actor: user.profile.full_name ?? user.id,
    })

    try {
      // external_code = avisoId numérico (lo que trae el email de consulta de Argenprop),
      // NO el IdOrigen alfanumérico → así las consultas matchean por código y por URL.
      await syncPortalPropertyMap(supabase, 'argenprop', aPublicar, String(pub.metadata?.avisoId ?? pub.externalId), pub.externalUrl,
        { idAnterior: avisoIdAnterior })
    } catch (bridgeErr) {
      console.warn('[ap-publish] no se pudo sincronizar portal_property_map', bridgeErr)
    }

    return NextResponse.json({ ok: true, externalId: pub.externalId, externalUrl: pub.externalUrl })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error' }, { status: 500 })
  }
}

/**
 * PATCH → { action: 'baja' | 'republish' }
 *  - 'baja'      → PUT estado/suspendido (reversible). status DB = 'paused'.
 *  - 'republish' → PUT estado/publicado (vuelve a Vigente). status DB = 'published'.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth()
    const { id } = await params
    if (!(await authorize(id, user.id, user.profile.role))) {
      return NextResponse.json({ error: 'forbidden' }, { status: 403 })
    }
    const body = (await req.json().catch(() => ({}))) as { action?: string; force?: boolean }
    const action = body.action
    if (action !== 'baja' && action !== 'republish') {
      return NextResponse.json({ error: 'action debe ser "baja" o "republish"' }, { status: 400 })
    }
    const supabase = getAdmin()
    const { data: listing } = await supabase
      .from('property_listings').select('external_id, metadata')
      .eq('property_id', id).eq('portal', 'argenprop').maybeSingle()
    if (!listing?.external_id) return NextResponse.json({ error: 'no listing to modify' }, { status: 404 })
    // Reactivar a mano una propiedad reservada/vendida pide confirmación (force).
    if (action === 'republish' && !body.force) {
      const { data: prop } = await supabase.from('properties').select('commercial_status, status').eq('id', id).maybeSingle()
      const bloqueo = prop ? bloqueoPorEstado(prop) : null
      if (bloqueo) return NextResponse.json({ error: bloqueo, code: 'PROPIEDAD_NO_DISPONIBLE' }, { status: 409 })
    }

    await initPortals(true)
    const ap = getAdapter('argenprop')
    if (!ap?.enabled) return NextResponse.json({ error: 'Argenprop not connected' }, { status: 412 })
    const adapter = ap as ArgenpropAdapter

    try {
      if (action === 'baja') {
        await adapter.unpublish(listing.external_id) // suspende (reversible)
      } else {
        await adapter.reactivar(listing.external_id) // vuelve a Vigente
      }
    } catch (err) {
      const { mensaje } = mensajeYDetalle(err)
      return NextResponse.json({ error: `${action} falló: ${mensaje}` }, { status: 502 })
    }

    const newStatus = action === 'baja' ? 'paused' : 'published'
    // Lo manual toma el control: se anota el estado real que quedó en Argenprop y
    // se borran las marcas de lo que hizo la plataforma por el estado comercial.
    const { data: fresca } = await supabase.from('property_listings').select('metadata')
      .eq('property_id', id).eq('portal', 'argenprop').maybeSingle()
    const metadata = fusionarMetadata(fresca?.metadata, {
      quitar: ['pausado_por_estado', 'cerrado_por_estado', 'estado_fallido'],
      poner: { ap_estado: action === 'baja' ? 'suspendido' : 'publicado' },
    })
    await supabase.from('property_listings')
      .update({ status: newStatus, last_error: null, metadata: metadata as never })
      .eq('property_id', id).eq('portal', 'argenprop')
    await supabase.from('property_publish_events').insert({
      property_id: id, portal: 'argenprop',
      event_type: action === 'baja' ? 'unpublished' : 'updated',
      payload: { action, status: newStatus }, actor: user.profile.full_name ?? user.id,
    })
    return NextResponse.json({ ok: true, status: newStatus })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error' }, { status: 500 })
  }
}
