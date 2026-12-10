import type { Property } from '../types'
import { AP_MAX_FOTOS_AVISO } from '../photo-limits'
import { fotosPublicables } from '../fotos-publicables'
import { tituloSugerido, TITULO_MAX_AP } from '../titulo-sugerido'
import { apCategoria, derivedPrefill, getApSchema, type ApField, type AttributeOverride } from './field-schema'
import { parseAddress } from '@/lib/properties/address'
import { numeroArgentino } from '../edicion-comun'
import { IDS_AP_DE_FICHA } from '../datos-de-ficha'

/** AvisoPublicacionDto — body de POST/PUT /v1/avisos (sección 6 doc). */
export interface AvisoPublicacionDto {
  IdAnunciante: number
  Titulo: string
  Descripcion: string
  Codigo: string
  AptoCredito?: boolean
  AceptaPermuta?: boolean
  Categoria: { Tipo: string; Subtipo?: string }
  Publicacion: { Visible: boolean }
  Precio: { Monto: number; Moneda: string; Operacion: string; Mostrar: boolean }
  Caracteristicas: { Id: string; Valor: string | number | boolean }[]
  Multimedia: { Tipo: string; Url: string }[]
  Localizacion: {
    Calle?: { Nombre: string; Numero: string }
    Latitud?: number
    Longitud?: number
    Localidad: { Id: string }
    Barrio?: { Id: string }
  }
  Contacto?: Record<string, unknown>
}

export interface ApMappingOptions {
  idAnunciante: number
  codigo: string
  /** Id de localidad (LOCALIDAD_2102 para CABA). */
  localidadId: string
  /** Id de barrio (obligatorio en CABA). null si no se pudo resolver. */
  barrioId?: string | null
  /** Overrides del wizard (claves = ApField.id). Pisan el prellenado derivado. */
  attributeOverrides?: Record<string, AttributeOverride>
}

// Campos del schema que NO son Caracteristicas (van a Precio/Categoria/AptoCredito).
const SPECIAL_FIELDS = new Set(['TIPO_OPERACION', 'MONEDA', 'SUBTIPO', 'APTO_CREDITO'])

/** Misma regla que muestra el paso Descripción del wizard (lib/portals/titulo-sugerido.ts). */
function buildTitulo(property: Property): string {
  return tituloSugerido(property, { max: TITULO_MAX_AP, conjuncion: true, tipoPorDefecto: 'Propiedad' })
}

/** Separa "José Luis Cantilo 4300, Villa Devoto, ..." → { Nombre, Numero }. */
export function parseCalleFromAddress(address: string): { Nombre: string; Numero: string } {
  const parts = parseAddress(address)
  if (parts.street && parts.number) return { Nombre: parts.street, Numero: parts.number }
  return { Nombre: (parts.street ?? address.trim()), Numero: 'S/N' }
}

export function propertyToAvisoDto(property: Property, opts: ApMappingOptions): AvisoPublicacionDto {
  const { tipo, subtipo: defaultSubtipo } = apCategoria(property)
  const derivados = derivedPrefill(property)
  // La ficha manda: un dato que la ficha tiene no lo pisa un override viejo del asistente.
  const overrides = Object.fromEntries(
    Object.entries(opts.attributeOverrides ?? {}).filter(([id]) => !(IDS_AP_DE_FICHA.has(id) && derivados[id])),
  )
  const eff: Record<string, AttributeOverride> = { ...derivados, ...overrides }

  const operacion = eff.TIPO_OPERACION?.value_id ?? 'VENTA'
  const moneda = eff.MONEDA?.value_id ?? (property.currency || 'USD').toUpperCase()
  const subtipo = eff.SUBTIPO?.value_id ?? defaultSubtipo

  // Caracteristicas: el resto de los campos del schema, tipados según su valueType.
  const fieldById = new Map<string, ApField>()
  const schema = getApSchema(property)
  for (const f of [...schema.required, ...schema.recommended]) fieldById.set(f.id, f)

  const caracteristicas: { Id: string; Valor: string | number | boolean }[] = []
  for (const [id, ov] of Object.entries(eff)) {
    if (SPECIAL_FIELDS.has(id)) continue
    const field = fieldById.get(id)
    const raw = ov.value_id ?? ov.value_name
    if (raw == null || raw === '') continue
    if (field && (field.valueType === 'number' || field.valueType === 'number_unit')) {
      // "600.000" tipeado en el wizard/visita es formato argentino (miles con
      // punto) — Number(...) leería el punto como decimal y daría 600. Mismo
      // parser que usa la edición de avisos publicados (edicion-comun.ts).
      const n = numeroArgentino(String(raw))
      if (!Number.isNaN(n)) caracteristicas.push({ Id: id, Valor: n })
    } else if (field && field.valueType === 'boolean') {
      caracteristicas.push({ Id: id, Valor: /^(s[ií]|true|1)$/i.test(String(raw)) })
    } else {
      caracteristicas.push({ Id: id, Valor: String(raw) })
    }
  }

  const multimedia: { Tipo: string; Url: string }[] = []
  // Solo enlaces https: Argenprop rechaza cualquier otra cosa con "Multimedia.Url:
  // Valor inválido" (pasó con una foto incrustada en base64, 2026-09-14).
  for (const url of fotosPublicables(property.photos).validas.slice(0, AP_MAX_FOTOS_AVISO)) multimedia.push({ Tipo: 'FOTO', Url: url })
  if (property.video_url) multimedia.push({ Tipo: 'VIDEO', Url: property.video_url })
  if (property.tour_3d_url) multimedia.push({ Tipo: 'TOUR', Url: property.tour_3d_url })

  return {
    IdAnunciante: opts.idAnunciante,
    Titulo: buildTitulo(property),
    Descripcion: property.description || buildTitulo(property),
    Codigo: opts.codigo,
    // AptoCredito en una operación que no es venta lo rechaza Argenprop (PUB003).
    ...(eff.APTO_CREDITO && operacion === 'VENTA' ? { AptoCredito: /^(s[ií]|true|1)$/i.test(eff.APTO_CREDITO.value_name ?? '') } : {}),
    Categoria: { Tipo: tipo, ...(subtipo ? { Subtipo: subtipo } : {}) },
    Publicacion: { Visible: true },
    Precio: { Monto: Math.round(property.asking_price), Moneda: moneda, Operacion: operacion, Mostrar: true },
    Caracteristicas: caracteristicas,
    Multimedia: multimedia,
    Localizacion: {
      Calle: parseCalleFromAddress(property.address),
      Latitud: property.latitude ?? undefined,
      Longitud: property.longitude ?? undefined,
      Localidad: { Id: opts.localidadId },
      ...(opts.barrioId ? { Barrio: { Id: opts.barrioId } } : {}),
    },
  }
}
