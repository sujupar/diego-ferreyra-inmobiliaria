/**
 * La ficha manda: UNA sola traducción ficha → portal, compartida por el alta
 * (mapping de ML y prellenado de Argenprop) y por la actualización de avisos
 * publicados (cambios-ficha.ts). Puro.
 *
 * Reglas (spec portales-sincronizacion, "La ficha manda"):
 *  - Un 0 se manda: cocheras 0 es un dato (y ML lo EXIGE en departamentos,
 *    sonda 0.2 del 2026-12-10). Antigüedad 0 = "A estrenar".
 *  - Un dato vacío (null) NO se manda: nunca borra lo que tenga el aviso.
 *  - El piso va a UNIT_FLOOR ("Número de piso de la unidad"), solo en
 *    departamento y PH. FLOORS es "Cantidad de pisos" del edificio: mandarle el
 *    piso de la unidad era un error.
 */
import { tituloSugerido, TITULO_MAX_ML } from './titulo-sugerido'

export interface FichaParaPortal {
  property_type: string | null
  operation_type: string | null
  rooms: number | null
  bedrooms: number | null
  bathrooms: number | null
  garages: number | null
  age: number | null
  floor: number | null
  covered_area: number | null
  total_area: number | null
  apto_credito: boolean | null
  apto_profesional: boolean | null
}

/** Las 8 columnas de características que sigue el trigger de la ficha. */
export const CARACTERISTICAS_FICHA = [
  'rooms', 'bedrooms', 'bathrooms', 'garages', 'age', 'floor', 'covered_area', 'total_area',
] as const

/** Valores de ML para los aptos (atributos boolean de inmuebles). */
export const APTO_SI_ML = '242085'
export const APTO_NO_ML = '242084'

/** Ids de ML que pasan a manejarse SOLO desde la ficha (solo lectura en los asistentes). */
export const IDS_ML_DE_FICHA = new Set([
  'ROOMS', 'BEDROOMS', 'FULL_BATHROOMS', 'PARKING_LOTS', 'PROPERTY_AGE', 'COVERED_AREA', 'TOTAL_AREA',
  'UNIT_FLOOR', 'SUITABLE_FOR_MORTGAGE_LOAN', 'PROFESSIONAL_USE_ALLOWED',
])
/** Ids de Argenprop que pasan a manejarse SOLO desde la ficha. */
export const IDS_AP_DE_FICHA = new Set([
  'CANTIDAD_AMBIENTES', 'CANTIDAD_DORMITORIOS', 'CANTIDAD_BANOS', 'CANTIDAD_COCHERAS', 'ANTIGUEDAD',
  'SUPERFICIE_CUBIERTA', 'SUPERFICIE_TOTAL', 'APTO_CREDITO', 'APTO_PROFESIONAL',
])

export interface AtributoMl { id: string; value_name?: string; value_id?: string }
export type ValorAp = { value_name?: string; value_id?: string }

const tipo = (p: Pick<FichaParaPortal, 'property_type'>) => (p.property_type ?? 'departamento').trim().toLowerCase()
const definido = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n)
const esVenta = (p: Pick<FichaParaPortal, 'operation_type'>) => {
  const op = (p.operation_type ?? 'venta').trim().toLowerCase()
  return op === 'venta'
}
/** Departamento y PH tienen número de piso de la unidad (en ML y apto profesional en Argenprop). */
const tienePisoDeUnidad = (p: Pick<FichaParaPortal, 'property_type'>) => ['departamento', 'ph'].includes(tipo(p))

export function atributosMlDeFicha(p: FichaParaPortal): AtributoMl[] {
  const out: AtributoMl[] = []
  const num = (id: string, n: number | null, unidad = '') => {
    if (definido(n)) out.push({ id, value_name: `${n}${unidad}` })
  }
  num('ROOMS', p.rooms)
  num('BEDROOMS', p.bedrooms)
  num('FULL_BATHROOMS', p.bathrooms)
  num('PARKING_LOTS', p.garages)
  num('COVERED_AREA', p.covered_area, ' m²')
  num('TOTAL_AREA', p.total_area, ' m²')
  if (definido(p.age)) out.push({ id: 'PROPERTY_AGE', value_name: p.age === 0 ? 'A estrenar' : `${p.age} años` })
  if (tienePisoDeUnidad(p) && definido(p.floor) && p.floor >= 0) out.push({ id: 'UNIT_FLOOR', value_name: String(p.floor) })
  if (p.apto_credito != null) out.push({ id: 'SUITABLE_FOR_MORTGAGE_LOAN', value_id: p.apto_credito ? APTO_SI_ML : APTO_NO_ML })
  if (p.apto_profesional != null) out.push({ id: 'PROFESSIONAL_USE_ALLOWED', value_id: p.apto_profesional ? APTO_SI_ML : APTO_NO_ML })
  return out
}

export function valoresApDeFicha(p: FichaParaPortal): Record<string, ValorAp> {
  const out: Record<string, ValorAp> = {}
  const num = (id: string, n: number | null) => { if (definido(n)) out[id] = { value_name: String(n) } }
  num('CANTIDAD_AMBIENTES', p.rooms)
  num('CANTIDAD_DORMITORIOS', p.bedrooms)
  num('CANTIDAD_BANOS', p.bathrooms)
  num('CANTIDAD_COCHERAS', p.garages)
  num('ANTIGUEDAD', p.age)
  num('SUPERFICIE_CUBIERTA', p.covered_area)
  num('SUPERFICIE_TOTAL', p.total_area)
  // AptoCredito en una operación que no es venta lo rechaza Argenprop (PUB003).
  if (p.apto_credito != null && esVenta(p)) out.APTO_CREDITO = { value_name: p.apto_credito ? 'Sí' : 'No' }
  // APTO_PROFESIONAL existe solo en la categoría DEPARTAMENTO (PH es subtipo de ella).
  if (p.apto_profesional != null && tienePisoDeUnidad(p)) out.APTO_PROFESIONAL = { value_name: p.apto_profesional ? 'Sí' : 'No' }
  return out
}

export interface FichaParaTexto {
  description: string | null
  title?: string | null
  property_type?: string | null
  rooms?: number | null
  neighborhood?: string | null
  tour_3d_url?: string | null
}

/**
 * Texto del aviso de ML. Es la MISMA función para el alta y para la
 * actualización: si el borrador eligió recorrido, el enlace se agrega al final
 * (ML no tiene campo de recorrido 3D) y un cambio de texto no lo borra.
 */
export function descripcionMl(p: FichaParaTexto, mediaChoice?: string): string {
  const base = (p.description ?? '').trim() ? p.description! : tituloSugerido(p, { max: TITULO_MAX_ML })
  if (mediaChoice === 'tour' && p.tour_3d_url) return `${base}\n\nRecorrido virtual 360°: ${p.tour_3d_url}`
  return base
}
