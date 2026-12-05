import { NextRequest, NextResponse } from 'next/server'
import { leerNota } from '@/lib/crm/revision'
import { guardarNota } from '@/lib/supabase/revision'
import { acceso, respuesta } from '../../acceso'

export const dynamic = 'force-dynamic'

/** Autoguardado de la nota de una tarjeta de revisión. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const a = await acceso(id, body?.tipo)
  if (!a.ok) return a.res
  const n = leerNota(body)
  if (!n.ok) return NextResponse.json({ error: n.error }, { status: 400 })
  try {
    return respuesta(await guardarNota(a.tipo, id, n.valor, a.userId, a.asesor))
  } catch (e) {
    console.error('[PUT /api/crm/revision/nota]', e)
    return NextResponse.json({ error: 'No se pudo guardar la nota.' }, { status: 500 })
  }
}
