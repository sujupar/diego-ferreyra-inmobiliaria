import { NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/get-user'

/**
 * GET /api/auth/me — quién mira y con qué rol (lo leen ~15 pantallas del navegador).
 * Usa `getUser`, la MISMA regla que el servidor (huecos-accesos-y-reporte, auditoría 1): antes
 * repetía la lógica de "ver como" sin mirar si quien mira sigue activo, y sin "ver como" nunca
 * miraba `is_active`. Ahora un usuario dado de baja recibe 401, con o sin "ver como".
 */
export async function GET() {
  try {
    const user = await getUser()
    if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
    const { id, role, full_name } = user.profile
    return NextResponse.json({ id, role, full_name })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Error' }, { status: 500 })
  }
}
