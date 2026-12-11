import 'server-only'
/** Lecturas y escrituras de los comentarios de una revisión. Service role: la barrera es la ruta. */
import { createClient } from '@supabase/supabase-js'
import type { FilaComentario } from '@/lib/revisiones/comentarios'

function sb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

type Fila = { item: string; autor: string | null; texto: string; actualizado_en: string; version: number | string; perfil: { full_name: string | null } | null }

export async function listarComentarios(revision: string): Promise<FilaComentario[]> {
  const { data, error } = await sb()
    .from('revision_comentarios')
    .select('item, autor, texto, actualizado_en, version, perfil:autor(full_name)')
    .eq('revision', revision)
    .order('actualizado_en', { ascending: true })
  if (error) throw new Error(`revisionComentarios.listar: ${error.message}`)
  return ((data ?? []) as unknown as Fila[]).map((f) => ({
    item: f.item, autor: f.autor, texto: f.texto, actualizado_en: f.actualizado_en, autor_nombre: f.perfil?.full_name ?? null,
    version: Number(f.version),
  }))
}

/** Un comentario por persona y por ítem (UNIQUE revision, item, autor). Solo pisa si la versión que
 *  llega es igual o más nueva que la guardada (igual: la misma versión es el mismo texto, mandado dos
 *  veces, por ejemplo al ocultar la pestaña y después por el timer): el guardado de cierre de pestaña puede cruzarse con uno que ya
 *  viajaba, y el que llega último no siempre es el último que se escribió. */
export async function guardarComentario(
  revision: string, item: string, autor: string, texto: string, version: number,
): Promise<{ actualizado_en: string; aplicado: boolean }> {
  const actualizado_en = new Date().toISOString()
  const db = sb()
  const actualizar = async () => {
    const { data, error } = await db.from('revision_comentarios')
      .update({ texto, version, actualizado_en })
      .eq('revision', revision).eq('item', item).eq('autor', autor).lte('version', version)
      .select('id')
    if (error) throw new Error(`revisionComentarios.guardar: ${error.message}`)
    return (data ?? []).length > 0
  }
  if (await actualizar()) return { actualizado_en, aplicado: true }
  // No había fila, o la que hay es más nueva. Insertar sin pisar; si otro la creó recién, reintentar.
  const { data, error } = await db.from('revision_comentarios')
    .upsert({ revision, item, autor, texto, version, actualizado_en }, { onConflict: 'revision,item,autor', ignoreDuplicates: true })
    .select('id')
  if (error) throw new Error(`revisionComentarios.guardar: ${error.message}`)
  if ((data ?? []).length > 0) return { actualizado_en, aplicado: true }
  // aplicado false: la base ya tiene una versión más nueva y se quedó con esa.
  return { actualizado_en, aplicado: await actualizar() }
}

/** A nombre de quién se guarda lo que se escribe desde el enlace privado: el dueño. Si hubiera más de
 *  un perfil activo con rol dueño, el más antiguo (la página muestra el nombre, así se ve). */
export async function leerDueno(): Promise<{ id: string; nombre: string } | null> {
  const { data, error } = await sb().from('profiles')
    .select('id, full_name').eq('role', 'dueno').eq('is_active', true)
    .order('created_at', { ascending: true }).limit(1)
  if (error) throw new Error(`revisionComentarios.dueno: ${error.message}`)
  const f = (data ?? [])[0] as { id: string; full_name: string | null } | undefined
  return f ? { id: f.id, nombre: f.full_name?.trim() || 'el dueño' } : null
}
