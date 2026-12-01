import { colorDeEtapa } from '@/lib/crm/color-etapa'
import type { EtapaCRM } from '@/lib/crm/etapas'
import { cn } from '@/lib/utils'

// La etapa en una fila de lista (crm-lista-retoque, design.md D1; maqueta pantalla 2): un
// punto del color de su columna del tablero y el nombre, sin chip ni fondo. El punto solo
// decora; el nombre siempre está escrito. La ficha sigue usando `ChipEtapa`.
export function PuntoEtapa({ etapa, etiqueta }: { etapa: EtapaCRM; etiqueta: string }) {
  return (
    <span data-etapa={etapa} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium">
      <span aria-hidden data-punto-etapa className={cn('size-2 shrink-0 rounded-full', colorDeEtapa(etapa))} />
      {etiqueta}
    </span>
  )
}
