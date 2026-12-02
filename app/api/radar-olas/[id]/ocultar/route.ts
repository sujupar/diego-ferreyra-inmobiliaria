import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getUser } from '@/lib/auth/get-user'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )
}

// POST: oculta una ola (deja de aparecer en /referencias).
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Id inválido' }, { status: 400 })

  const { data, error } = await admin().from('radar_olas')
    .update({ estado: 'oculta', updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) {
    console.error('[radar-olas] no se pudo ocultar la ola:', error.message)
    return NextResponse.json({ error: 'No se pudo completar' }, { status: 500 })
  }
  if ((data ?? []).length === 0) return NextResponse.json({ error: 'No existe esa ola' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
