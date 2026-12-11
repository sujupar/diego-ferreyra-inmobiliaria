// Parte el texto de un mensaje de muestra en segmentos para dibujarlo sin HTML crudo:
// *así* es negrita (como en WhatsApp) y [[así]] es la frase que cambia entre la plantilla de
// marketing y la de utilidad. Lo demás viaja como texto: React lo escapa.
export interface Segmento { texto: string; negrita?: true; resaltado?: true }

const PATRON = /\*([^*\n]+)\*|\[\[(.+?)\]\]/g

export function segmentos(texto: string): Segmento[] {
  const out: Segmento[] = []
  let desde = 0
  for (const m of texto.matchAll(PATRON)) {
    const i = m.index ?? 0
    if (i > desde) out.push({ texto: texto.slice(desde, i) })
    out.push(m[1] !== undefined ? { texto: m[1], negrita: true } : { texto: m[2], resaltado: true })
    desde = i + m[0].length
  }
  if (desde < texto.length) out.push({ texto: texto.slice(desde) })
  return out
}
