import type { Property } from '../types'
import type { AttributeOverride } from './category-attributes'
import { atributosMlDeFicha } from '../datos-de-ficha'

/**
 * Los atributos que salen de la FICHA (la misma traducción que usa el alta y la
 * actualización de avisos, `datos-de-ficha.ts`). En el asistente se muestran
 * de solo lectura: al publicar, la ficha manda sobre lo que se cargue ahí.
 */
export function prefillDeFicha(property: Property): Record<string, AttributeOverride> {
  const out: Record<string, AttributeOverride> = {}
  for (const a of atributosMlDeFicha(property)) {
    out[a.id] = a.value_id ? { value_id: a.value_id } : { value_name: a.value_name }
  }
  return out
}

/** Atributos derivables de los campos de la propiedad, para prellenar el schema de ML. */
export function derivedPrefill(property: Property): Record<string, AttributeOverride> {
  const out = prefillDeFicha(property)
  // number_unit: ML exige unidad explícita (sino rechaza el aviso). Mismo formato que derivedAttributes.
  if (property.expensas) out.MAINTENANCE_FEE = { value_name: `${property.expensas} ARS` }
  return out
}
