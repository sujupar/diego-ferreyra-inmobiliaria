import { redirect } from 'next/navigation'
import { getUser } from '@/lib/auth/get-user'
import { puedeRevisar } from '@/lib/crm/revision'
import { cargarRevision } from '@/lib/supabase/revision-pagina'
import { SinAccesoLista } from '@/components/crm/cartera/SinAcceso'
import { RevisionPendientes } from '@/components/crm/revision/RevisionPendientes'

export const dynamic = 'force-dynamic'

export default async function ResultadosTasacionesPage({ searchParams }: { searchParams: Promise<{ asesor?: string }> }) {
  const user = await getUser()
  if (!user) redirect('/login?next=/crm/resultados-tasaciones')
  if (!puedeRevisar(user, 'coordinadas')) return <SinAccesoLista titulo="No tenés acceso a esta página" />
  const { asesor } = await searchParams
  return <RevisionPendientes datos={await cargarRevision('coordinadas', user, typeof asesor === 'string' ? asesor : null)} />
}
