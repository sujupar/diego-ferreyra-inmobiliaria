import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/get-user'
import { puedeVerLlamadas } from '@/lib/metrics/acceso-metricas'
import { seccionLlamadasDelPeriodo } from '@/lib/metrics/tablero/llamadas-servidor'

export const dynamic = 'force-dynamic'

const FECHA = /^\d{4}-\d{2}-\d{2}$/

/**
 * GET /api/metrics/llamadas?desde&hasta — la sección "Llamadas a las solicitudes" sola
 * (crm-llamadas-coordinacion, D1). La ven quienes ven Métricas y la coordinación, que no ve
 * nada más del negocio. JSON siempre (nunca redirige: el fetch la seguiría).
 */
export async function GET(req: NextRequest) {
  const u = await getUser()
  if (!u || !u.profile.is_active) {
    return NextResponse.json({ error: 'Se venció la sesión. Volvé a entrar.' }, { status: 401 })
  }
  if (!puedeVerLlamadas(u.profile.role)) {
    return NextResponse.json({ error: 'No tenés permiso para ver estas métricas.' }, { status: 403 })
  }
  const sp = req.nextUrl.searchParams
  const desde = sp.get('desde') ?? '', hasta = sp.get('hasta') ?? ''
  if (!FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) {
    return NextResponse.json({ error: 'Fechas inválidas.' }, { status: 400 })
  }
  const llamadas = await seccionLlamadasDelPeriodo({ desde, hasta })
  return NextResponse.json({ llamadas })
}

