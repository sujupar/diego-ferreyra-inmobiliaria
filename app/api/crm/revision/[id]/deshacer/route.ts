import { NextRequest, NextResponse } from 'next/server'
import { deshacer } from '@/lib/supabase/revision'
import { acceso, respuesta } from '../../acceso'

export const dynamic = 'force-dynamic'

/** Deshace un descarte hecho desde la revisión. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const a = await acceso(id, body?.tipo)
  if (!a.ok) return a.res
  try {
    return respuesta(await deshacer(a.tipo, id, a.userId, a.asesor))
  } catch (e) {
    console.error('[POST /api/crm/revision/deshacer]', e)
    return NextResponse.json({ error: 'No se pudo deshacer. Probá de nuevo.' }, { status: 500 })
  }
}
