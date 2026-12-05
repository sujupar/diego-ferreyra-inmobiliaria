import { redirect } from 'next/navigation'
import { getUser } from '@/lib/auth/get-user'
import { puedeRevisar } from '@/lib/crm/revision'
import { cargarRevision } from '@/lib/supabase/revision-pagina'
import { SinAccesoLista } from '@/components/crm/cartera/SinAcceso'
import { RevisionPendientes } from '@/components/crm/revision/RevisionPendientes'

export const dynamic = 'force-dynamic'

export default async function RevisarSolicitudesPage() {
  const user = await getUser()
  if (!user) redirect('/login?next=/crm/revisar-solicitudes')
  if (!puedeRevisar(user, 'solicitudes')) return <SinAccesoLista titulo="No tenés acceso a esta página" />
  return <RevisionPendientes datos={await cargarRevision('solicitudes', user, null)} />
}
