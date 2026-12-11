import { NextRequest, NextResponse } from 'next/server'
import { leerComentario } from '@/lib/revisiones/comentarios'
import { revisionDelEnlace } from '@/lib/revisiones/enlace-privado'
import { guardarComentario, leerDueno } from '@/lib/supabase/revision-comentarios'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ token: string }> }

/** Autoguardado desde el enlace privado (sin sesión). El token se valida por forma y hash antes de
 *  tocar la base; un token que no es responde 404, igual que una revisión que no existe. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { token } = await params
  const revision = revisionDelEnlace(token)
  if (!revision) return NextResponse.json({ error: 'No encontramos esta revisión.' }, { status: 404 })
  const c = leerComentario(revision, await req.json().catch(() => null))
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 })
  try {
    const dueno = await leerDueno()
    if (!dueno) return NextResponse.json({ error: 'No encontramos esta revisión.' }, { status: 404 })
    return NextResponse.json({ ok: true, ...(await guardarComentario(revision, c.item, dueno.id, c.texto, c.version)) })
  } catch (e) {
    console.error('[PUT /api/public/revision/comentarios]', e)
    return NextResponse.json({ error: 'No se pudo guardar el comentario.' }, { status: 500 })
  }
}
