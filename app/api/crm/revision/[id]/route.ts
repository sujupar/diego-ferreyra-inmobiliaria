import { NextRequest, NextResponse } from 'next/server'
import { enArgentina } from '@/lib/crm/horario-laboral'
import { leerDecision } from '@/lib/crm/revision'
import { decidir } from '@/lib/supabase/revision'
import { acceso, respuesta } from '../acceso'

export const dynamic = 'force-dynamic'

/** Aplica la decisión de una tarjeta de revisión (crm-revisar-pendientes). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json().catch(() => null)
  const a = await acceso(id, body?.tipo)
  if (!a.ok) return a.res
  const d = leerDecision(body, a.tipo, enArgentina(new Date()).fecha)
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400 })
  try {
    return respuesta(await decidir(a.tipo, id, d.valor, a.userId, a.asesor))
  } catch (e) {
    console.error('[POST /api/crm/revision]', e)
    return NextResponse.json({ error: 'No se pudo guardar. Probá de nuevo.' }, { status: 500 })
  }
}
