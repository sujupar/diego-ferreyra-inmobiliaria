'use client'
import { DescripcionDelAviso } from '@/components/properties/descripcion/DescripcionDelAviso'
import { TITULO_MAX_ML } from '@/lib/portals/titulo-sugerido'
import type { MlDraft } from '../types'

interface Props {
  propertyId: string
  draft: MlDraft
  onChange: (p: Partial<MlDraft>) => void
  onValidityChange: (ok: boolean) => void
}

/**
 * La descripción se crea UNA vez, en la ficha, con el método de Diego; este paso
 * la toma y deja retocarla. Solo si no hay, ofrece generarla (ver DescripcionDelAviso).
 */
export function StepDescription({ propertyId, draft, onChange, onValidityChange }: Props) {
  return (
    <div className="space-y-3">
    <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
      El título y el texto son los de la ficha: lo que cambies acá queda guardado en la ficha
      y se actualiza en los dos portales (MercadoLibre y Argenprop).
    </p>
    <DescripcionDelAviso
      propertyId={propertyId}
      title={draft.title}
      description={draft.description}
      tituloMax={TITULO_MAX_ML}
      onChange={onChange}
      onValidityChange={onValidityChange}
    />
    </div>
  )
}
