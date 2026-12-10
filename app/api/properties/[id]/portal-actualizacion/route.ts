import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@supabase/supabase-js'
import { requireAuth } from '@/lib/auth/require-role'
import { puedeDifundir } from '@/lib/properties/difusion-access-server'
import { writeAudit } from '@/lib/portals/audit'
import { fusionarMetadata, MENSAJE_EN_CURSO } from '@/lib/portals/sincronizar-portal'
import { conReservaListing } from '@/lib/portals/reserva-listing'
import { estadoComercialEfectivo } from '@/lib/properties/commercial-status'
import type { Database, Json } from '@/types/database.types'

const cuerpo = z.object({
  portal: z.enum(['mercadolibre', 'argenprop']),
  /** ficha = cambios de la ficha que fallaron 3 veces; estado = el estado comercial que no se pudo aplicar. */
  tipo: z.enum(['ficha', 'estado']).default('ficha'),
})

function esRegistro(v: unknown): v is Record<string, Json> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** "Reintentar" un envío automático que se rindió: vuelve a encolarlo. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireAuth()
  if (user.profile.role === 'abogado') return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const { id } = await params
  if (!(await puedeDifundir(id, user.id, user.profile.role, 'difundir'))) return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  const p = cuerpo.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 })
  const { portal, tipo } = p.data
  const supabase = createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  const { data: l } = await supabase.from('property_listings').select('id, status, metadata')
    .eq('property_id', id).eq('portal', portal).maybeSingle()
  if (!l) return NextResponse.json({ error: 'No hay un envío fallido para reintentar.' }, { status: 409 })
  // Un fallo de ESTADO puede ser justamente el de cerrar el aviso.
  if (tipo === 'ficha' && l.status === 'closed') return NextResponse.json({ error: 'Este aviso ya está cerrado.' }, { status: 409 })

  let estadoObjetivo: string | null = null
  if (tipo === 'estado') {
    // Se reintenta el estado de AHORA, no el que falló: si la propiedad cambió desde entonces, manda el último.
    const { data: prop } = await supabase.from('properties').select('commercial_status, status').eq('id', id).maybeSingle()
    if (!prop) return NextResponse.json({ error: 'not_found' }, { status: 404 })
    estadoObjetivo = estadoComercialEfectivo({ commercialStatus: prop.commercial_status, status: prop.status })
  }

  const r = await conReservaListing(supabase, l.id, async () => {
    const { data: fila } = await supabase.from('property_listings').select('metadata').eq('id', l.id).maybeSingle()
    const meta = esRegistro(fila?.metadata) ? fila.metadata : {}
    if (tipo === 'ficha') {
      const fallida = meta.actualizacion_fallida
      if (!esRegistro(fallida)) return { error: 'No hay un envío fallido para reintentar.' }
      // Lo que falló MÁS lo que el trigger haya anotado después.
      const cambios = [...new Set([...textos(fallida.cambios_ficha), ...textos(meta.cambios_ficha)])]
      const metadata = fusionarMetadata(meta, {
        quitar: ['actualizacion_fallida'],
        poner: { needs_update: true, intentos_actualizacion: 0, cambios_ficha: cambios },
      })
      const { error } = await supabase.from('property_listings').update({ metadata: metadata as Json }).eq('id', l.id)
      return error ? { error: 'No se pudo reintentar.' } : { payload: { cambios_ficha: cambios } }
    }
    if (!esRegistro(meta.estado_fallido)) return { error: 'No hay un cambio de estado fallido para reintentar.' }
    const metadata = fusionarMetadata(meta, { quitar: ['estado_fallido'], poner: { estado_objetivo: estadoObjetivo } })
    const { error } = await supabase.from('property_listings').update({ metadata: metadata as Json }).eq('id', l.id)
    return error ? { error: 'No se pudo reintentar.' } : { payload: { estado_objetivo: estadoObjetivo } }
  })
  if (r.ocupado) return NextResponse.json({ error: MENSAJE_EN_CURSO }, { status: 409 })
  if ('error' in r.valor) return NextResponse.json({ error: r.valor.error }, { status: 409 })

  await writeAudit(supabase, {
    listingId: l.id, propertyId: id, portal, eventType: 'retried',
    payload: { tipo, ...r.valor.payload }, actor: user.profile.full_name ?? user.id,
  })
  return NextResponse.json({ ok: true })
}
