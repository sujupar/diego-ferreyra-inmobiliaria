import { redirect } from 'next/navigation'
import { getUser } from '@/lib/auth/get-user'
import { puedeLimpiar } from '@/lib/auth/limpieza'
import { listarPendientes } from '@/lib/supabase/completar-clientes'
import { SinAccesoLista } from '@/components/crm/cartera/SinAcceso'
import { CompletarClientes } from '@/components/crm/completar/CompletarClientes'

export const dynamic = 'force-dynamic'

export default async function CompletarClientesPage() {
  const user = await getUser()
  if (!user) redirect('/login?next=/crm/completar-clientes')
  if (!puedeLimpiar(user)) return <SinAccesoLista titulo="No tenés acceso a esta página" />
  let datos: Awaited<ReturnType<typeof listarPendientes>> | null = null
  try {
    datos = await listarPendientes()
  } catch (e) {
    console.error('[/crm/completar-clientes]', e)
  }
  return <CompletarClientes datos={datos} />
}
