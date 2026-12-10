/**
 * Qué se manda solo a los portales cuando cambia la ficha. Puro.
 *
 * La ficha manda (change portales-ficha-manda, 2026-12-10): título, texto,
 * fotos, expensas, características y aptos salen de la ficha. El precio sigue
 * llegando solo si la persona confirmó actualizarlo (portal-actualizacion).
 * Antes (2026-09-26) título y descripción quedaban afuera porque los
 * asistentes de publicación los escribían en la ficha en cada "Siguiente":
 * ahora los pasan a la ficha recién al PUBLICAR, así que reenviarlos es lo
 * correcto (y los dos portales quedan iguales a propósito).
 *
 * Las traducciones viven en datos-de-ficha.ts, las mismas del alta.
 */
import { fotosPublicables } from './fotos-publicables'
import type { CambiosMl } from './mercadolibre/edicion'
import type { CambiosAp } from './argenprop/edicion'
import { atributosMlDeFicha, valoresApDeFicha, descripcionMl, type FichaParaPortal, type FichaParaTexto } from './datos-de-ficha'
import { tituloSugerido, TITULO_MAX_ML, TITULO_MAX_AP } from './titulo-sugerido'

export type CampoFicha =
  | 'precio' | 'fotos' | 'expensas'
  | 'titulo' | 'descripcion' | 'caracteristicas' | 'apto_credito' | 'apto_profesional'
const CONOCIDOS: readonly CampoFicha[] = [
  'precio', 'fotos', 'expensas', 'titulo', 'descripcion', 'caracteristicas', 'apto_credito', 'apto_profesional',
]

type Ficha = { asking_price: number; photos: unknown[] | null; expensas: number | null }
  & Partial<FichaParaPortal> & Partial<FichaParaTexto>

/** Lo que el worker sabe del aviso vivo / del borrador y la ficha no. */
export interface ContextoMl {
  /** `metadata.media_choice` del borrador: si es 'tour', el texto lleva el enlace del recorrido. */
  mediaChoice?: string
  /** Valor vivo de FLOORS ("Cantidad de pisos") en el aviso, si tiene. */
  floorsVivo?: string | null
}

const IDS_APTOS_ML: Record<string, 'apto_credito' | 'apto_profesional'> = {
  SUITABLE_FOR_MORTGAGE_LOAN: 'apto_credito', PROFESSIONAL_USE_ALLOWED: 'apto_profesional',
}
const IDS_APTOS_AP: Record<string, 'apto_credito' | 'apto_profesional'> = {
  APTO_CREDITO: 'apto_credito', APTO_PROFESIONAL: 'apto_profesional',
}

export function leerCambiosFicha(metadata: unknown): CampoFicha[] {
  const raw = (metadata as { cambios_ficha?: unknown } | null)?.cambios_ficha
  if (!Array.isArray(raw)) return []
  return CONOCIDOS.filter(c => raw.includes(c))
}

/**
 * Fotos publicables desde la ficha, o `undefined` si no queda ninguna. Si
 * TODAS las fotos se borraron o eran base64, un array vacío se traduciría en
 * `pictures: []`/`Multimedia` sin FOTO → el envío VACIARÍA el aviso publicado
 * en vez de no tocar sus fotos. Omitir el campo entero es lo seguro.
 */
function fotosONada(photos: unknown[] | null): string[] | undefined {
  const validas = fotosPublicables(photos).validas
  return validas.length > 0 ? validas : undefined
}

function fichaCompleta(p: Ficha): FichaParaPortal {
  return {
    property_type: p.property_type ?? null, operation_type: p.operation_type ?? null,
    rooms: p.rooms ?? null, bedrooms: p.bedrooms ?? null, bathrooms: p.bathrooms ?? null, garages: p.garages ?? null,
    age: p.age ?? null, floor: p.floor ?? null, covered_area: p.covered_area ?? null, total_area: p.total_area ?? null,
    apto_credito: p.apto_credito ?? null, apto_profesional: p.apto_profesional ?? null,
  }
}
const textoDe = (p: Ficha): FichaParaTexto => ({
  description: p.description ?? null, title: p.title ?? null, property_type: p.property_type ?? null,
  rooms: p.rooms ?? null, neighborhood: p.neighborhood ?? null, tour_3d_url: p.tour_3d_url ?? null,
})

export function cambiosMlDesdeFicha(campos: CampoFicha[], p: Ficha, ctx: ContextoMl = {}): CambiosMl {
  const out: CambiosMl = { valores: {} }
  if (campos.includes('precio')) out.precio = p.asking_price
  if (campos.includes('fotos')) {
    const fotos = fotosONada(p.photos)
    if (fotos) out.fotos = fotos
  }
  if (campos.includes('expensas')) out.valores.MAINTENANCE_FEE = p.expensas ? { value_name: `${p.expensas} ARS` } : null
  if (campos.includes('titulo')) out.titulo = tituloSugerido(textoDe(p), { max: TITULO_MAX_ML })
  if (campos.includes('descripcion')) out.descripcion = descripcionMl(textoDe(p), ctx.mediaChoice)

  for (const a of atributosMlDeFicha(fichaCompleta(p))) {
    const apto = IDS_APTOS_ML[a.id]
    if (apto ? !campos.includes(apto) : !campos.includes('caracteristicas')) continue
    out.valores[a.id] = a.value_id ? { value_id: a.value_id } : { value_name: a.value_name }
  }
  // FLOORS ("Cantidad de pisos") recibía el piso de la unidad por un error del
  // mapeo viejo. Si el valor vivo es justo el piso de la ficha, lo escribió la
  // plataforma: se vacía. Si es otro número, alguien lo cargó a propósito.
  if (campos.includes('caracteristicas') && ctx.floorsVivo != null && p.floor != null
    && ctx.floorsVivo.trim() === String(p.floor)) out.valores.FLOORS = null
  return out
}

export function cambiosApDesdeFicha(campos: CampoFicha[], p: Ficha): CambiosAp {
  const out: CambiosAp = { valores: {} }
  if (campos.includes('precio')) out.precio = p.asking_price
  if (campos.includes('fotos')) {
    const fotos = fotosONada(p.photos)
    if (fotos) out.fotos = fotos
  }
  if (campos.includes('expensas')) out.valores.EXPENSAS = p.expensas ? { value_name: String(p.expensas) } : null
  const tituloAp = () => tituloSugerido(textoDe(p), { max: TITULO_MAX_AP, conjuncion: true, tipoPorDefecto: 'Propiedad' })
  if (campos.includes('titulo')) out.titulo = tituloAp()
  // Mismo texto que el alta (mapping.ts): Argenprop lleva el recorrido como multimedia, no en el texto.
  if (campos.includes('descripcion')) out.descripcion = (p.description ?? '').trim() ? p.description! : tituloAp()

  for (const [id, v] of Object.entries(valoresApDeFicha(fichaCompleta(p)))) {
    const apto = IDS_APTOS_AP[id]
    if (apto ? !campos.includes(apto) : !campos.includes('caracteristicas')) continue
    out.valores[id] = v
  }
  return out
}
