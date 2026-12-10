'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { aptosEnConflicto, ETIQUETA_APTO, type ConflictoApto } from '@/lib/portals/aptos-conflicto'

/**
 * Franja "Revisar" para los aptos en los que MercadoLibre y Argenprop decían
 * distinto cuando se cargaron por primera vez en la ficha. Se elige en
 * "Modificar ficha"; desde ahí la ficha manda en los dos. Si la red falla, no
 * muestra nada (nunca un error).
 */
export function AptosEnConflicto({ propertyId, ficha }: {
  propertyId: string
  ficha: { apto_credito?: boolean | null; apto_profesional?: boolean | null }
}) {
  const [listings, setListings] = useState<{ metadata: unknown }[]>([])

  useEffect(() => {
    let vivo = true
    fetch(`/api/properties/${propertyId}/listings`)
      .then(r => (r.ok ? r.json() : { data: [] }))
      .then(j => { if (vivo) setListings(Array.isArray(j?.data) ? j.data : []) })
      .catch(() => { if (vivo) setListings([]) })
    return () => { vivo = false }
  }, [propertyId])

  const conflictos: ConflictoApto[] = aptosEnConflicto(listings, ficha)
  if (conflictos.length === 0) return null
  return (
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="flex items-start gap-2">
        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
        <span>
          Revisar: los portales no coinciden.{' '}
          {conflictos.map(c => `${ETIQUETA_APTO[c.campo]}: MercadoLibre dice ${c.mercadolibre}, Argenprop dice ${c.argenprop}.`).join(' ')}{' '}
          Elegí el valor en “Modificar ficha” y se actualiza en los dos.
        </span>
      </p>
    </div>
  )
}
