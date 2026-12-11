import { requireRole } from '@/lib/auth/require-role'
import { agrupar } from '@/lib/revisiones/comentarios'
import { REVISION } from '@/lib/revisiones/flujo-whatsapp-tasaciones'
import { listarComentarios } from '@/lib/supabase/revision-comentarios'
import { RevisionFlujoWhatsapp } from '@/components/revisiones/RevisionFlujoWhatsapp'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Flujo de WhatsApp para tasaciones · Revisión' }

/** La propuesta del flujo de WhatsApp para que el dueño la revise y comente. Solo dueño y admin. */
export default async function RevisionFlujoWhatsappPage() {
  const user = await requireRole('dueno', 'admin')
  const comentarios = agrupar(await listarComentarios(REVISION), user.id)
  return <RevisionFlujoWhatsapp comentarios={comentarios} yo={user.id} />
}
