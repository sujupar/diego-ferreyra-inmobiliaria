/**
 * Título y texto que la persona escribe en un asistente de publicación. Puro.
 *
 * Quedan como BORRADOR del listing (metadata) mientras se arma el aviso, y pasan
 * a la ficha recién al PUBLICAR. Antes el autoguardado de cada "Siguiente" los
 * escribía directo en la ficha: con la ficha mandando sobre los portales, eso
 * cambiaría el aviso del OTRO portal con un texto a medio escribir.
 */
export const CLAVE_BORRADOR_TITULO = 'borrador_titulo'
export const CLAVE_BORRADOR_DESCRIPCION = 'borrador_descripcion'
const LARGO_TITULO = 60
const LARGO_DESCRIPCION = 5000

type Meta = Record<string, unknown> | null | undefined
interface Textos { title: string | null; description: string | null }

/** Lo que el PATCH del asistente guarda en el borrador (no en la ficha). */
export function parcheBorrador(body: { title?: unknown; description?: unknown }): Record<string, string> {
  const out: Record<string, string> = {}
  // Un título vacío no pisa nada (antes cada "Siguiente" guardaba '').
  if (typeof body.title === 'string' && body.title.trim()) {
    out[CLAVE_BORRADOR_TITULO] = body.title.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, LARGO_TITULO)
  }
  if (typeof body.description === 'string') out[CLAVE_BORRADOR_DESCRIPCION] = body.description.slice(0, LARGO_DESCRIPCION)
  return out
}

/** La ficha tal como quedaría al publicar: lo del borrador encima de lo guardado. */
export function fichaConBorrador<P extends Textos>(property: P, meta: Meta): P {
  const t = meta?.[CLAVE_BORRADOR_TITULO], d = meta?.[CLAVE_BORRADOR_DESCRIPCION]
  return {
    ...property,
    ...(typeof t === 'string' && t.trim() ? { title: t } : {}),
    ...(typeof d === 'string' ? { description: d } : {}),
  }
}

/** Qué hay que escribir en la ficha al publicar (solo lo que cambia). */
export function parcheFichaAlPublicar(property: Textos, meta: Meta): Partial<Textos> {
  const final = fichaConBorrador(property, meta)
  const out: Partial<Textos> = {}
  if (final.title !== property.title) out.title = final.title
  if (final.description !== property.description) out.description = final.description
  return out
}

/** Claves a quitar de la metadata una vez publicado. */
export const CLAVES_BORRADOR = [CLAVE_BORRADOR_TITULO, CLAVE_BORRADOR_DESCRIPCION] as const
