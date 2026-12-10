import type { CambiosDeValores, Valor, Valores } from '@/lib/portals/edicion-comun'
import type { CampoAtributo } from './AttrField'

function legible(campo: CampoAtributo | undefined, v: Valor | null | undefined): string {
  if (!v || (!v.value_id && !v.value_name)) return 'vacío'
  if (v.value_id && campo?.allowedValues) return campo.allowedValues.find(a => a.id === v.value_id)?.name ?? v.value_id
  return v.value_name ?? v.value_id ?? 'vacío'
}

export function resumenDeCambios(cambios: CambiosDeValores, campos: readonly CampoAtributo[], antes: Valores): string[] {
  const porId = new Map(campos.map(c => [c.id, c]))
  return Object.entries(cambios).map(([id, v]) => `${porId.get(id)?.name ?? id}: ${legible(porId.get(id), antes[id])} → ${legible(porId.get(id), v)}`)
}

/**
 * `property_listings.metadata.actualizacion_fallida` viaja como `Record<string, unknown> | null`
 * (columna Json sin schema) — este guard evita el `as` al leerlo en el panel de gestión.
 */
export function esFalloActualizacion(x: unknown): x is { motivo: string } {
  return typeof x === 'object' && x !== null && typeof (x as { motivo?: unknown }).motivo === 'string'
}

/**
 * Mensaje para cuando el `fetch` de guardar() TIRA (sin red, DNS caído,
 * timeout del navegador) — antes de que exista una Response que leer, así
 * que `leerJson()` no llega a correr. Sin esto el catch dejaba pasar el error
 * crudo del navegador (o nada) y la persona perdía lo que había tipeado sin
 * saber por qué se quedó ahí. Un solo mensaje fijo: no importa la forma
 * exacta del error (TypeError de fetch, lo que sea), lo único accionable
 * para la persona es "probá de nuevo".
 */
export function mensajeDeErrorDeRed(_e: unknown): string {
  return 'No se pudo conectar. Revisá la conexión y probá de nuevo.'
}

export interface AvisoEnCamino {
  /** El estado comercial cambió y el worker todavía no lo aplicó en el portal. */
  actualizandoEstado: boolean
  /** Fallo al aplicar el estado; `rendido` = se agotaron los intentos y hace falta Reintentar. */
  falloEstado: { motivo: string; intentos: number; rendido: boolean } | null
  /** Fallo al mandar cambios de la ficha (3 intentos agotados). */
  falloFicha: { motivo: string } | null
}

/** Lo que la tarjeta del portal muestra sobre envíos automáticos en curso o fallidos. Puro. */
export function avisoEnCamino(metadata: Record<string, unknown> | null | undefined): AvisoEnCamino {
  const m = metadata ?? {}
  const objetivo = typeof m.estado_objetivo === 'string' && m.estado_objetivo.length > 0
  const f = m.estado_fallido as { motivo?: unknown; intentos?: unknown } | undefined
  const falloEstado = f && typeof f === 'object' && typeof f.motivo === 'string'
    ? { motivo: f.motivo, intentos: typeof f.intentos === 'number' ? f.intentos : 1, rendido: !objetivo }
    : null
  const ff = m.actualizacion_fallida
  return {
    actualizandoEstado: objetivo,
    falloEstado,
    falloFicha: esFalloActualizacion(ff) ? { motivo: ff.motivo } : null,
  }
}
