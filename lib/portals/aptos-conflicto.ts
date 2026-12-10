/**
 * Aptos en los que los dos portales no coinciden (lo anota la carga inicial,
 * `scripts/cargar-aptos-desde-portales.ts`, en `metadata.apto_en_conflicto` de
 * los listings). Mientras la ficha diga "Sin definir" se muestra para que
 * alguien elija; en cuanto la ficha tiene un valor, deja de mostrarse solo.
 */
export type CampoApto = 'apto_credito' | 'apto_profesional'
export const ETIQUETA_APTO: Record<CampoApto, string> = { apto_credito: 'Apto crédito', apto_profesional: 'Apto profesional' }

export interface ConflictoApto { campo: CampoApto; mercadolibre: string; argenprop: string }

const CAMPOS: CampoApto[] = ['apto_credito', 'apto_profesional']

export function aptosEnConflicto(
  listings: readonly { metadata: unknown }[],
  ficha: { apto_credito?: boolean | null; apto_profesional?: boolean | null },
): ConflictoApto[] {
  const out = new Map<CampoApto, ConflictoApto>()
  for (const l of listings) {
    const m = l.metadata as { apto_en_conflicto?: unknown } | null
    const c = m?.apto_en_conflicto
    if (!c || typeof c !== 'object') continue
    for (const campo of CAMPOS) {
      if (ficha[campo] != null || out.has(campo)) continue
      const v = (c as Record<string, unknown>)[campo] as { mercadolibre?: unknown; argenprop?: unknown } | undefined
      if (v && typeof v.mercadolibre === 'string' && typeof v.argenprop === 'string') {
        out.set(campo, { campo, mercadolibre: v.mercadolibre, argenprop: v.argenprop })
      }
    }
  }
  return CAMPOS.flatMap(c => (out.has(c) ? [out.get(c)!] : []))
}
