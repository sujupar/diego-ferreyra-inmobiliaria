import 'server-only'
/** Lecturas y escrituras de los comentarios de una revisión. Service role: la barrera es la ruta. */
import { createClient } from '@supabase/supabase-js'
import type { FilaComentario } from '@/lib/revisiones/comentarios'

function sb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

type Fila = { item: string; autor: string | null; texto: string; actualizado_en: string; perfil: { full_name: string | null } | null }

export async function listarComentarios(revision: string): Promise<FilaComentario[]> {
  const { data, error } = await sb()
    .from('revision_comentarios')
    .select('item, autor, texto, actualizado_en, perfil:autor(full_name)')
    .eq('revision', revision)
    .order('actualizado_en', { ascending: true })
  if (error) throw new Error(`revisionComentarios.listar: ${error.message}`)
  return ((data ?? []) as unknown as Fila[]).map((f) => ({
    item: f.item, autor: f.autor, texto: f.texto, actualizado_en: f.actualizado_en, autor_nombre: f.perfil?.full_name ?? null,
  }))
}

/** Un comentario por persona y por ítem: el autoguardado pisa el anterior (UNIQUE revision, item, autor). */
export async function guardarComentario(revision: string, item: string, autor: string, texto: string): Promise<{ actualizado_en: string }> {
  const actualizado_en = new Date().toISOString()
  const { error } = await sb()
    .from('revision_comentarios')
    .upsert({ revision, item, autor, texto, actualizado_en }, { onConflict: 'revision,item,autor' })
  if (error) throw new Error(`revisionComentarios.guardar: ${error.message}`)
  return { actualizado_en }
}
