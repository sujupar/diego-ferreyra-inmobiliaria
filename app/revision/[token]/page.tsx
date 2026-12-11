import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { agrupar } from '@/lib/revisiones/comentarios'
import { revisionDelEnlace } from '@/lib/revisiones/enlace-privado'
import { leerDueno, listarComentarios } from '@/lib/supabase/revision-comentarios'
import { RevisionFlujoWhatsapp } from '@/components/revisiones/RevisionFlujoWhatsapp'

/**
 * La revisión del flujo de WhatsApp abierta desde su enlace privado (change revision-enlace-privado):
 * sin iniciar sesión. Pública en el middleware (`/revision/`); la barrera es el token. Lo que se
 * escribe se guarda a nombre del dueño. `no-referrer`: el token no viaja a los sitios que se abran
 * desde acá. Sin indexar.
 */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Flujo de WhatsApp para tasaciones · Revisión',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

export default async function RevisionPorEnlace({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const revision = revisionDelEnlace(token)
  if (!revision) notFound()
  const dueno = await leerDueno()
  if (!dueno) notFound()
  const comentarios = agrupar(await listarComentarios(revision), dueno.id, revision)
  return (
    // `yo` solo separa lo que recuerda la pestaña: una clave del enlace, sin mandar el id del dueño
    // al navegador. El autor lo decide el servidor al guardar.
    <RevisionFlujoWhatsapp comentarios={comentarios} yo={`enlace:${revision}`}
      enlace={{ destino: `/api/public/revision/${token}/comentarios`, comoQuien: dueno.nombre }} />
  )
}
