import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/get-user'
import { puedeLimpiar } from '@/lib/auth/limpieza'
import { buscarContactos } from '@/lib/supabase/completar-clientes'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Iniciá sesión de nuevo.' }, { status: 401 })
  if (!puedeLimpiar(user)) return NextResponse.json({ error: 'Solo el dueño y el admin.' }, { status: 403 })
  try {
    return NextResponse.json({ contactos: await buscarContactos(new URL(req.url).searchParams.get('q') ?? '') })
  } catch (e) {
    console.error('[GET /api/crm/completar-clientes/buscar]', e)
    return NextResponse.json({ error: 'No se pudo buscar.' }, { status: 500 })
  }
}
