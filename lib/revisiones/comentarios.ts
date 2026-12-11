// Comentarios de una revisión (change revision-flujo-whatsapp). Puro: quién comenta, qué ítem
// vale y cómo se agrupa lo que vuelve de la base. Las rutas y la página usan SOLO esto.
import { ITEMS_COMENTABLES, REVISION } from './flujo-whatsapp-tasaciones'

export const MAX_POR_ITEM = 3000
/** El comentario general es donde Diego deja lo más detallado: tiene más lugar. */
export const MAX_GENERAL = 10000

// Mapa sin prototipo: un nombre como "toString" o "__proto__" no puede pasar por revisión válida.
const REVISIONES: Record<string, readonly string[]> = Object.assign(Object.create(null) as Record<string, readonly string[]>, {
  [REVISION]: ITEMS_COMENTABLES,
})

type U = { profile: { role: string; is_active: boolean } } | null

/** Comentan el dueño y los admin. La revisión es una propuesta del negocio: no es para el equipo. */
export function puedeComentar(u: U): boolean {
  return !!u && u.profile.is_active === true && ['admin', 'dueno'].includes(u.profile.role)
}

export function esRevision(x: unknown): x is string {
  return typeof x === 'string' && Object.prototype.hasOwnProperty.call(REVISIONES, x)
}

export type Leido = { ok: true; item: string; texto: string; version: number } | { ok: false; error: string }

/** Valida el cuerpo del autoguardado. El texto vacío vale: es la forma de borrar un comentario.
 *  No se recorta el texto: se guarda mientras la persona escribe y un espacio final es legítimo.
 *  `version` la pone la caja y siempre crece: si dos guardados llegan cruzados (por ejemplo, el de
 *  cierre de pestaña antes que uno que ya viajaba), la base se queda con el de version más alta. */
export function leerComentario(revision: string, body: unknown): Leido {
  const items = esRevision(revision) ? REVISIONES[revision] : []
  const b = body as { item?: unknown; texto?: unknown } | null
  if (typeof b?.item !== 'string' || !items.includes(b.item)) return { ok: false, error: 'No encontramos esta sección.' }
  if (typeof b.texto !== 'string') return { ok: false, error: 'Falta el comentario.' }
  const texto = b.texto.replace(/\r\n/g, '\n')
  const max = b.item === 'general' ? MAX_GENERAL : MAX_POR_ITEM
  if (texto.length > max) return { ok: false, error: `El comentario puede tener hasta ${max} caracteres.` }
  const version = (b as { version?: unknown }).version
  if (typeof version !== 'number' || !Number.isSafeInteger(version) || version <= 0) return { ok: false, error: 'Falta la versión del comentario.' }
  return { ok: true, item: b.item, texto, version }
}

export interface FilaComentario { item: string; autor: string | null; texto: string; actualizado_en: string; autor_nombre: string | null; version?: number }
export interface ComentarioDeOtro { autor: string; texto: string; actualizado_en: string }
export interface Comentarios { mios: Record<string, string>; versiones: Record<string, number>; otros: Record<string, ComentarioDeOtro[]> }

/** Lo de quien mira va a su campo editable; lo de los demás se muestra debajo, solo lectura. */
export function agrupar(filas: FilaComentario[], yo: string, revision: string = REVISION): Comentarios {
  const items = esRevision(revision) ? REVISIONES[revision] : []
  const mios: Record<string, string> = {}
  const versiones: Record<string, number> = {}
  const otros: Record<string, ComentarioDeOtro[]> = {}
  for (const f of filas) {
    if (!items.includes(f.item)) continue
    if (f.autor === yo) { mios[f.item] = f.texto; versiones[f.item] = Number(f.version ?? 0); continue }
    if (!f.texto.trim()) continue
    ;(otros[f.item] ??= []).push({ autor: f.autor === null ? 'Usuario eliminado' : f.autor_nombre ?? 'Sin nombre', texto: f.texto, actualizado_en: f.actualizado_en })
  }
  return { mios, versiones, otros }
}
