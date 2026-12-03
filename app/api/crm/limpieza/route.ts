import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getUser } from '@/lib/auth/get-user'
import { puedeLimpiar } from '@/lib/auth/limpieza'
import { esAsesorAsignable } from '@/lib/deals/asesor-asignable'
import { ACCIONES, MAX_POR_TANDA, MOTIVO_COPIA, type Accion } from '@/lib/crm/limpieza'
import { esUuid } from '@/lib/crm/id-valido'
import { aplicarLimpieza } from '@/lib/supabase/limpieza'

export const dynamic = 'force-dynamic'
const error = (status: number, mensaje: string) => NextResponse.json({ error: mensaje }, { status })

/** Aplica una tanda de limpieza (crm-limpieza). `getUser` y no `requireAuth`: ese redirige. */
export async function POST(req: NextRequest) {
  const user = await getUser()
  if (!user) return error(401, 'Iniciá sesión de nuevo.')
  if (!puedeLimpiar(user)) return error(403, 'Solo el dueño y el admin pueden limpiar procesos.')
  try {
    const b = (await req.json().catch(() => null)) as Record<string, unknown> | null
    const accion = b?.accion as Accion
    const ids = Array.isArray(b?.ids) ? [...new Set(b.ids as unknown[])] : []
    if (!ACCIONES.includes(accion)) return error(400, 'Acción desconocida.')
    if (ids.length === 0 || ids.length > MAX_POR_TANDA || !ids.every((x): x is string => typeof x === 'string' && esUuid(x))) {
      return error(400, `Elegí entre 1 y ${MAX_POR_TANDA} procesos.`)
    }
    let motivo: string | null = null
    if (accion === 'descartar') {
      motivo = typeof b?.motivo === 'string' ? b.motivo.trim().slice(0, 300) : ''
      if (!motivo) return error(400, 'Elegí un motivo.')
    } else if (accion === 'copia') motivo = MOTIVO_COPIA
    let asesorId: string | null = null
    if (accion === 'asignar') {
      asesorId = typeof b?.asesorId === 'string' && esUuid(b.asesorId) ? b.asesorId : null
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
      if (!asesorId || !(await esAsesorAsignable(db, asesorId))) return error(400, 'Elegí un asesor activo.')
    }
    return NextResponse.json(
      await aplicarLimpieza({ accion, ids: ids as string[], autorId: user.id, motivo, asesorId, conTarea: b?.conTarea === true }, new Date()),
    )
  } catch (e) {
    console.error('[POST /api/crm/limpieza]', e)
    return error(500, 'No se pudo aplicar. No cambió nada: probá de nuevo.')
  }
}
