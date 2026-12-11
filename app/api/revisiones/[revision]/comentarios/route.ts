import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/get-user'
import { esRevision, leerComentario, puedeComentar } from '@/lib/revisiones/comentarios'
import { guardarComentario } from '@/lib/supabase/revision-comentarios'

export const dynamic = 'force-dynamic'

type Ctx = { params: Promise<{ revision: string }> }

/** Sesión, rol y revisión. La lectura la hace la página en el servidor, con la misma regla de rol. */
async function acceso(revision: string) {
  const user = await getUser()
  if (!user) return { ok: false as const, res: NextResponse.json({ error: 'Iniciá sesión de nuevo.' }, { status: 401 }) }
  if (!puedeComentar(user)) return { ok: false as const, res: NextResponse.json({ error: 'No tenés acceso a esta revisión.' }, { status: 403 }) }
  if (!esRevision(revision)) return { ok: false as const, res: NextResponse.json({ error: 'No encontramos esta revisión.' }, { status: 404 }) }
  return { ok: true as const, userId: user.id }
}

/** Autoguardado del comentario de quien escribe sobre un ítem. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { revision } = await params
  const a = await acceso(revision)
  if (!a.ok) return a.res
  const c = leerComentario(revision, await req.json().catch(() => null))
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, ...(await guardarComentario(revision, c.item, a.userId, c.texto, c.version)) })
  } catch (e) {
    console.error('[PUT /api/revisiones/comentarios]', e)
    return NextResponse.json({ error: 'No se pudo guardar el comentario.' }, { status: 500 })
  }
}
