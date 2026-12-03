import { redirect } from 'next/navigation'
import { getUser } from '@/lib/auth/get-user'
import { puedeLimpiar } from '@/lib/auth/limpieza'
import { cargarLimpieza, type DatosLimpieza } from '@/lib/supabase/limpieza'
import { SinAccesoLista } from '@/components/crm/cartera/SinAcceso'
import { LimpiezaCRM } from '@/components/crm/limpieza/LimpiezaCRM'

// Limpieza del CRM (crm-limpieza). De servidor: decide el acceso y pasa solo datos planos.
export const dynamic = 'force-dynamic'

export default async function LimpiezaPage() {
  const user = await getUser()
  if (!user) redirect('/login')
  if (!puedeLimpiar(user)) return <SinAccesoLista titulo="No tenés acceso a Limpieza" />
  let datos: DatosLimpieza | null = null
  try {
    datos = await cargarLimpieza(new Date())
  } catch (e) {
    console.error('[/crm/limpieza]', e)
  }
  return <LimpiezaCRM datos={datos} />
}
