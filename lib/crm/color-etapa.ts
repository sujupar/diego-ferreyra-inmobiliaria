// El color de cada etapa (crm-lista-retoque, design.md D1): la rayita de la columna del
// tablero y el punto de la fila de la lista. Un solo lugar, así una etapa tiene el mismo
// color en las dos vistas. Solo decora: el nombre de la etapa siempre va escrito.
//
// Las clases van ESCRITAS ENTERAS: Tailwind las busca como texto en el código.
import type { EtapaCRM } from './etapas'

const COLOR: Partial<Record<EtapaCRM, string>> = {
  solicitud: 'bg-[#2342A8]',
  coordinada: 'bg-[#2F6FD6]',
  no_realizada: 'bg-[#9AA3B2]',
  realizada: 'bg-[#3A8F7C]',
  entregada: 'bg-[#6A5BC7]',
  seguimiento: 'bg-[#B07A1E]',
}

/** Las etapas que no son columna del tablero (captada, descartado, clase gratuita, comprador): gris. */
export function colorDeEtapa(etapa: EtapaCRM): string {
  return COLOR[etapa] ?? 'bg-muted-foreground'
}
