import { redirect } from 'next/navigation'
import { getUser } from '@/lib/auth/get-user'
import { vistaDeMetricas } from '@/lib/metrics/acceso-metricas'
import { LlamadasCoordinacion } from '@/components/metrics/llamadas/LlamadasCoordinacion'
import { MetricasCompletas } from './MetricasCompletas'

// Métricas (crm-llamadas-coordinacion, D1). De SERVIDOR: decide por el rol de la sesión qué se
// muestra. El admin y el dueño ven todo; la coordinación, solo sus llamadas; el resto vuelve
// al Inicio (antes la página no tenía guarda). Al cliente no cruza nada: cada vista carga lo
// suyo por su ruta, que vuelve a mirar el rol.
export const dynamic = 'force-dynamic'

export default async function MetricsPage() {
  const user = await getUser()
  if (!user) redirect('/login')
  const vista = vistaDeMetricas(user.profile.role)
  if (vista === 'completa') return <MetricasCompletas />
  if (vista === 'llamadas') return <LlamadasCoordinacion />
  redirect('/')
}
