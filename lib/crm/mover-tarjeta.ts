// Qué pasa al mover una tarjeta del tablero a otra etapa (crm-mover-tarjetas, design.md D1).
// Puro. Solo los pasos simples se hacen en la ventana; los que tienen su propio formulario en
// el proceso (visita, reagendar, seguimiento con su tarea) llevan ahí; para atrás o
// salteando etapas no se hace (auditoría de artefactos 3 y 4).
import { validarDatosCliente } from '@/lib/deals/proceso-manual'
import type { EtapaCRM } from './etapas'

export type Destino = EtapaCRM | 'descartar'

/** En la ventana: coordinar, no_realizada, entregar, descartar. Al proceso: visita, reagendar, seguimiento. */
export type Movimiento = 'coordinar' | 'no_realizada' | 'entregar' | 'descartar' | 'visita' | 'reagendar' | 'seguimiento'

const TABLA: Partial<Record<EtapaCRM, Partial<Record<EtapaCRM, Movimiento>>>> = {
  solicitud: { coordinada: 'coordinar' },
  coordinada: { no_realizada: 'no_realizada', realizada: 'visita' },
  no_realizada: { coordinada: 'reagendar' },
  realizada: { entregada: 'entregar' },
  entregada: { seguimiento: 'seguimiento' },
}

export function movimiento(desde: EtapaCRM, hacia: Destino): Movimiento | null {
  if (hacia === 'descartar') return 'descartar'
  return TABLA[desde]?.[hacia] ?? null
}

/** Los destinos posibles desde esa etapa que son columna de la vista, y siempre "descartar". */
export function destinos(desde: EtapaCRM, columnas: readonly EtapaCRM[]): Destino[] {
  return [...columnas.filter((c) => movimiento(desde, c) !== null), 'descartar']
}

export function seHaceEnLaVentana(m: Movimiento): boolean {
  return m === 'coordinar' || m === 'no_realizada' || m === 'entregar' || m === 'descartar'
}

/** Lo que lee la ventana del proceso (`GET /api/deals/[id]`). */
export interface ProcesoParaMover {
  origin: string | null
  contact_id: string | null
  property_address: string | null
  property_type: string | null
  property_type_other: string | null
  neighborhood: string | null
  rooms: number | null
  contacts: { full_name: string | null; phone: string | null; email: string | null } | null
}

const TIPOS = ['departamento', 'casa', 'ph', 'otro']

/**
 * Lo que le falta al proceso para coordinarlo desde la ventana: las MISMAS reglas que
 * `POST /api/deals` (`validarDatosCliente` + dirección, tipo, barrio y ambientes). Vacío =
 * se puede (auditoría de artefactos 5).
 */
export function faltaParaCoordinar(p: ProcesoParaMover): string[] {
  const faltan: string[] = []
  if (!p.property_address?.trim()) faltan.push('Falta la dirección de la propiedad.')
  const cliente = validarDatosCliente(
    { nombre: p.contacts?.full_name, telefono: p.contacts?.phone, email: p.contacts?.email },
    p.property_address,
  )
  if (!cliente.ok) faltan.push(...cliente.errores)
  if (!p.property_type || !TIPOS.includes(p.property_type) || (p.property_type === 'otro' && !p.property_type_other?.trim())) {
    faltan.push('Falta qué tipo de propiedad es.')
  }
  if (!p.neighborhood?.trim()) faltan.push('Falta el barrio.')
  if (!p.rooms || p.rooms < 1) faltan.push('Faltan los ambientes.')
  return faltan
}

/** La clase gratuita y un proceso sin persona se coordinan desde el formulario (la ruta da 409). */
export function coordinarEnVentana(p: ProcesoParaMover): boolean {
  return p.origin !== 'clase_gratuita' && !!p.contact_id && faltaParaCoordinar(p).length === 0
}
