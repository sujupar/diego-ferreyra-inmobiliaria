import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/get-user'
import { puedeLimpiar } from '@/lib/auth/limpieza'
import { leerResolucion } from '@/lib/crm/completar-clientes'
import { esUuid } from '@/lib/crm/id-valido'
import { resolver } from '@/lib/supabase/completar-clientes'

export const dynamic = 'force-dynamic'

/** Resuelve un proceso con tasación sin cliente (crm-completar-clientes). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Iniciá sesión de nuevo.' }, { status: 401 })
  if (!puedeLimpiar(user)) return NextResponse.json({ error: 'Solo el dueño y el admin.' }, { status: 403 })
  const { id } = await params
  if (!esUuid(id)) return NextResponse.json({ error: 'No encontramos este proceso.' }, { status: 404 })
  try {
    const r = leerResolucion(await req.json().catch(() => null), null)
    if (!r.ok) return NextResponse.json({ error: r.errores.join(' '), errores: r.errores }, { status: 400 })
    const hecho = await resolver(id, r.valor, user.id)
    return hecho.ok ? NextResponse.json(hecho) : NextResponse.json({ error: hecho.error }, { status: hecho.status })
  } catch (e) {
    console.error('[POST /api/crm/completar-clientes]', e)
    return NextResponse.json({ error: 'No se pudo guardar. Probá de nuevo.' }, { status: 500 })
  }
}
