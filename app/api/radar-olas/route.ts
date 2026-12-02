import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getUser } from '@/lib/auth/get-user'
import type { OlaVista } from '@/lib/radar-olas/tipos'

export const dynamic = 'force-dynamic'

// service_role: la RLS de las tablas del radar solo deja leer a `authenticated`.
// Guardamos la sesión con getUser() y leemos con service_role, igual que /api/video-refs.
function admin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  )
}

const BUCKET = 'video-refs'
const SHORTCODE_OK = /^[A-Za-z0-9_-]{5,40}$/
const LOTE = 100
const TRES_DIAS_MS = 3 * 86_400_000
const normalizarCuenta = (c: string) => c.replace(/^@/, '').trim().toLowerCase()

interface OlaFila {
  id: string; tipo: 'tema' | 'formato'; titulo: string
  resumen: string | null; preguntas_gente: string | null; adaptacion_diego: string | null
  shortcodes: string[] | null; ejemplos: string[] | null
  cuentas: number | null; primera_vez: string | null; ultima_vez: string | null
}
interface ClasifFila {
  ig_shortcode: string; cuenta: string; multiplicador: number | null
  vistas: number | null; publicado_at: string
}

const COLUMNAS = 'id, tipo, titulo, resumen, preguntas_gente, adaptacion_diego, shortcodes, ejemplos, cuentas, primera_vez, ultima_vez'

// GET: olas activas (la más reciente primero) con sus reels y los ejemplos reproducibles.
export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  try {
    const db = admin()
    const { data, error } = await db.from('radar_olas').select(COLUMNAS)
      .eq('estado', 'activa')
      .order('ultima_vez', { ascending: false })
    if (error) throw new Error(error.message)
    const filas = (data ?? []) as OlaFila[]

    // Un solo select de clasificados para todas las olas (en lotes de 100 si hay muchos).
    const todos = [...new Set(filas.flatMap((o) => o.shortcodes ?? []))]
    const porShortcode = new Map<string, ClasifFila>()
    for (let i = 0; i < todos.length; i += LOTE) {
      const { data: c, error: e2 } = await db.from('radar_clasificados')
        .select('ig_shortcode, cuenta, multiplicador, vistas, publicado_at')
        .in('ig_shortcode', todos.slice(i, i + LOTE))
      if (e2) throw new Error(e2.message)
      for (const r of (c ?? []) as ClasifFila[]) porShortcode.set(r.ig_shortcode, r)
    }

    // URLs firmadas (1 h) de video y portada de los ejemplos, en un solo llamado.
    const ejemplosUnicos = [...new Set(filas.flatMap((o) => o.ejemplos ?? []))].filter((s) => SHORTCODE_OK.test(s))
    const paths = ejemplosUnicos.flatMap((s) => [`radar/${s}.mp4`, `radar/${s}.jpg`])
    const firmas = new Map<string, string>()
    if (paths.length > 0) {
      const { data: s } = await db.storage.from(BUCKET).createSignedUrls(paths, 3600)
      for (const x of s ?? []) if (x.path && x.signedUrl) firmas.set(x.path, x.signedUrl)
    }

    // "Creciendo" se calcula al pedir: la columna guardada se congela en la última corrida que
    // tocó la ola y con los días queda vieja.
    const desde3 = Date.now() - TRES_DIAS_MS
    const cuentasRecientes = (o: OlaFila) => new Set(
      (o.shortcodes ?? [])
        .map((sc) => porShortcode.get(sc))
        .filter((c): c is ClasifFila => !!c && Date.parse(c.publicado_at) >= desde3)
        .map((c) => normalizarCuenta(c.cuenta)),
    ).size

    const olas: OlaVista[] = filas.map((o) => ({
      id: o.id,
      tipo: o.tipo,
      titulo: o.titulo,
      resumen: o.resumen ?? '',
      preguntas_gente: o.preguntas_gente ?? '',
      adaptacion_diego: o.adaptacion_diego ?? '',
      cuentas: o.cuentas ?? 0,
      primera_vez: o.primera_vez ?? '',
      ultima_vez: o.ultima_vez ?? '',
      cuentas_ultimos_3_dias: cuentasRecientes(o),
      ejemplos: (o.ejemplos ?? []).map((sc) => {
        const c = porShortcode.get(sc)
        const ok = SHORTCODE_OK.test(sc)
        return {
          shortcode: sc,
          cuenta: c ? `@${c.cuenta}` : '',
          multiplicador: c?.multiplicador ?? null,
          video_url: ok ? firmas.get(`radar/${sc}.mp4`) ?? null : null,
          portada_url: ok ? firmas.get(`radar/${sc}.jpg`) ?? null : null,
        }
      }),
      reels: (o.shortcodes ?? [])
        .map((sc) => porShortcode.get(sc))
        .filter((c): c is ClasifFila => !!c)
        .sort((a, b) => (b.multiplicador ?? -Infinity) - (a.multiplicador ?? -Infinity))
        .map((c) => ({
          shortcode: c.ig_shortcode,
          cuenta: `@${c.cuenta}`,
          multiplicador: c.multiplicador,
          vistas: c.vistas,
          publicado_at: c.publicado_at,
          url: `https://www.instagram.com/reel/${c.ig_shortcode}/`,
        })),
    }))

    return NextResponse.json({ olas })
  } catch (e) {
    console.error('[radar-olas] no se pudieron leer las olas:', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'No se pudieron leer las olas' }, { status: 500 })
  }
}
