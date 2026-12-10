'use client'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { soloElMensaje } from '@/lib/portals/types'
import { avisoEnCamino } from './editar-aviso-estado'

/**
 * Lo que la plataforma está haciendo sola con este aviso (o no pudo hacer):
 * llevar el estado comercial al portal y mandar los cambios de la ficha.
 */
export function AvisoEnCaminoCard({ metadata, onReintentar }: {
  metadata: Record<string, unknown> | null | undefined
  onReintentar: (tipo: 'ficha' | 'estado') => void
}) {
  const a = avisoEnCamino(metadata)
  return (
    <>
      {a.actualizandoEstado && !a.falloEstado && (
        <p role="status" className="flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          Actualizando el estado en el portal… (tarda un par de minutos)
        </p>
      )}
      {a.falloEstado && !a.falloEstado.rendido && (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          No se pudo cambiar el estado en el portal ({soloElMensaje(a.falloEstado.motivo)}). Se reintenta solo
          (intento {a.falloEstado.intentos} de 3).
        </p>
      )}
      {a.falloEstado?.rendido && (
        <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
          <p>No se pudo cambiar el estado en el portal después de 3 intentos: {soloElMensaje(a.falloEstado.motivo)}</p>
          <Button size="sm" variant="outline" onClick={() => onReintentar('estado')}>Reintentar</Button>
        </div>
      )}
      {a.falloFicha && (
        <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 space-y-2">
          <p>No se pudo mandar un cambio de la ficha a este portal: {soloElMensaje(a.falloFicha.motivo)}</p>
          <Button size="sm" variant="outline" onClick={() => onReintentar('ficha')}>Reintentar</Button>
        </div>
      )}
    </>
  )
}
