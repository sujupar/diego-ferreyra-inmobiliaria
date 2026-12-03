import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/get-user'
import { puedeLimpiar } from '@/lib/auth/limpieza'
import { esUuid } from '@/lib/crm/id-valido'
import { deshacerLimpieza } from '@/lib/supabase/limpieza'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Iniciá sesión de nuevo.' }, { status: 401 })
  if (!puedeLimpiar(user)) return NextResponse.json({ error: 'Solo el dueño y el admin pueden limpiar procesos.' }, { status: 403 })
  try {
    const b = (await req.json().catch(() => null)) as { lote?: unknown } | null
    if (typeof b?.lote !== 'string' || !esUuid(b.lote)) return NextResponse.json({ error: 'Falta la tanda.' }, { status: 400 })
    return NextResponse.json(await deshacerLimpieza(b.lote, user.id))
  } catch (e) {
    console.error('[POST /api/crm/limpieza/deshacer]', e)
    return NextResponse.json({ error: 'No se pudo deshacer. Probá de nuevo.' }, { status: 500 })
  }
}
