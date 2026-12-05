import 'server-only'
// Lo que cargan las dos páginas de revisión (crm-revisar-pendientes): misma forma, otra lista.
import { asesorDeLaLista, veTodas, type TipoRevision } from '@/lib/crm/revision'
import { listar, resueltos } from './revision'
import type { DatosRevision } from '@/components/crm/revision/RevisionPendientes'

type U = { id: string; profile: { role: string; is_active?: boolean | null } }

export async function cargarRevision(tipo: TipoRevision, user: U, pedido: string | null): Promise<DatosRevision | null> {
  const asesor = tipo === 'coordinadas' ? asesorDeLaLista(user, pedido) : null
  try {
    const [l, r] = await Promise.all([listar(tipo, asesor), resueltos(tipo, asesor)])
    return { tipo, items: l.items, resueltos: r, asesores: l.asesores, veTodas: veTodas(user), asesorElegido: veTodas(user) ? asesor : null }
  } catch (e) {
    console.error(`[revision ${tipo}]`, e)
    return null
  }
}
