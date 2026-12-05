import { NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/get-user'
import { esUuid } from '@/lib/crm/id-valido'
import { asesorDeLaLista, leerTipo, puedeRevisar, type TipoRevision } from '@/lib/crm/revision'

/**
 * La puerta común de las rutas de revisión: sesión, tipo de lista, rol e id. `asesor` es de quién son
 * las coordinadas que puede tocar (`null` = todas, dueño y admin).
 */
export async function acceso(id: string, tipoCrudo: unknown):
  Promise<{ ok: true; userId: string; tipo: TipoRevision; asesor: string | null } | { ok: false; res: NextResponse }> {
  const user = await getUser()
  if (!user) return { ok: false, res: NextResponse.json({ error: 'Iniciá sesión de nuevo.' }, { status: 401 }) }
  const tipo = leerTipo(tipoCrudo)
  if (!tipo) return { ok: false, res: NextResponse.json({ error: 'Lista desconocida.' }, { status: 400 }) }
  if (!puedeRevisar(user, tipo)) return { ok: false, res: NextResponse.json({ error: 'No tenés acceso a esta lista.' }, { status: 403 }) }
  if (!esUuid(id)) return { ok: false, res: NextResponse.json({ error: 'No encontramos este proceso.' }, { status: 404 }) }
  return { ok: true, userId: user.id, tipo, asesor: tipo === 'coordinadas' ? asesorDeLaLista(user, null) : null }
}

export function respuesta(r: { ok: true; avisos: string[] } | { ok: false; status: number; error: string; faltan?: unknown }) {
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: r.error, faltan: r.faltan }, { status: r.status })
}
