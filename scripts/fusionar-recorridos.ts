/**
 * crm-un-proceso-por-recorrido: une en UN proceso los recorridos partidos de una misma persona.
 *
 * Qué se absorbe (nunca avanzó: sin día, sin visita, sin tasación):
 *   - una solicitud abierta, o
 *   - un proceso ya cerrado como copia (Limpieza, acción 'copia') o descartado por la revisión
 *     con motivo "Ya se trabajó en otro proceso".
 * Dentro de qué proceso (el "que queda"):
 *   - el proceso más avanzado de la persona (coordinado o más), si existe y la dirección es compatible;
 *   - si no, la solicitud abierta MÁS VIEJA de la persona (su primera entrada).
 * El que queda hereda la fecha de entrada más vieja y la atribución (origen, anuncio, variante) de esa
 * primera entrada. Tareas, actividades, historial de etapas, envíos del formulario y videos pasan al que
 * queda. El absorbido se guarda ENTERO en `crm_fusion` (para deshacer) y se borra.
 *
 *   node --env-file=.env.local --import tsx scripts/fusionar-recorridos.ts            # simula (ROLLBACK)
 *   node --env-file=.env.local --import tsx scripts/fusionar-recorridos.ts --aplicar  # aplica
 */
import { Client } from 'pg'

const APLICAR = process.argv.includes('--aplicar')
const AVANZADO = `(o.scheduled_date IS NOT NULL OR o.scheduled_at IS NOT NULL OR o.visited_at IS NOT NULL OR o.appraisal_id IS NOT NULL
  OR o.stage IN ('scheduled','not_visited','visited','appraisal_sent','followup','captured'))`
const MOVER = [
  ['tasks', 'deal_id'], ['contact_activities', 'deal_id'], ['deal_stage_history', 'deal_id'],
  ['funnel_lead_submissions', 'deal_id'], ['video_bienvenida_enlaces', 'deal_id'], ['video_bienvenida_enlaces', 'deal_envio'],
  ['ghl_webhook_log', 'deal_id'],
] as const

type Deal = Record<string, any>

function direccionReal(d: string | null): string {
  const t = (d ?? '').trim()
  // Las direcciones de relleno de la landing ("Tasación - Nombre", "Sin dirección", vacías) no identifican nada.
  // Mismo formato que `buildPlaceholderAddress` (lib/funnel/placeholder.ts): "{etiqueta} — {nombre}".
  if (!t || /^(sin direcci|solicitud de tasaci[oó]n — |clase gratuita — |tasaci[oó]n\s*[-–:])/i.test(t)) return ''
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
}
const compatibles = (a: Deal, b: Deal) => {
  const x = direccionReal(a.property_address), y = direccionReal(b.property_address)
  // Mismos números: "cabildo200" está contenido en "cabildo2000" (revisión del PR #133).
  const n = (s: string) => (s.match(/\d+/g) ?? []).join(',')
  if (x && y && n(x) && n(y) && n(x) !== n(y)) return false
  return !x || !y || x === y || x.includes(y) || y.includes(x)
}

async function main() {
  const c = new Client({
    host: 'aws-0-us-west-2.pooler.supabase.com', port: 5432, user: 'postgres.mncsnastmcjdjxrehdep',
    password: process.env.SUPABASE_DB_PASSWORD, database: 'postgres', ssl: { rejectUnauthorized: false },
  })
  await c.connect()
  const q = async (s: string, v?: unknown[]) => (await c.query(s, v)).rows as Deal[]
  try {
    await c.query('BEGIN')
    await c.query("SET LOCAL lock_timeout='5s'")
    await c.query(`CREATE TABLE IF NOT EXISTS public.crm_fusion (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lote uuid NOT NULL,
      absorbido_id uuid NOT NULL, queda_id uuid NOT NULL REFERENCES public.deals(id) ON DELETE CASCADE,
      absorbido jsonb NOT NULL, queda_antes jsonb NOT NULL, movidos jsonb NOT NULL,
      creado_en timestamptz NOT NULL DEFAULT now(), deshecho_en timestamptz)`)
    await c.query(`ALTER TABLE public.crm_fusion ENABLE ROW LEVEL SECURITY`)
    await c.query(`REVOKE ALL ON public.crm_fusion FROM anon, authenticated`)

    // Las personas: contacto, o mismo email / mismo teléfono (últimos 10) entre contactos distintos.
    const todos = await q(`SELECT d.*, lower(ct.email) _email, right(regexp_replace(coalesce(ct.phone,''),'\\D','','g'),10) _tel,
        EXISTS (SELECT 1 FROM crm_limpieza l WHERE l.deal_id=d.id AND l.deshecho_en IS NULL
          AND (l.accion='copia' OR l.motivo ILIKE 'Ya se trabajó en otro proceso%')) _copia
      FROM deals d LEFT JOIN contacts ct ON ct.id=d.contact_id
      WHERE d.stage NOT IN ('clase_gratuita','comprador') AND coalesce(d.property_address,'') NOT ILIKE '[TEST%'
        AND coalesce(ct.full_name,'') !~* 'julian parra'`)
    const padre = new Map<string, string>()
    const raiz = (x: string): string => { const p = padre.get(x) ?? x; if (p === x) return x; const r = raiz(p); padre.set(x, r); return r }
    const unir = (a: string, b: string) => padre.set(raiz(a), raiz(b))
    const porClave = new Map<string, string>()
    for (const d of todos) {
      padre.set(d.id, d.id)
      for (const k of [d.contact_id && `c:${d.contact_id}`, d._email && `e:${d._email}`, d._tel?.length === 10 && `t:${d._tel}`].filter(Boolean) as string[]) {
        const otro = porClave.get(k)
        if (otro) unir(d.id, otro); else porClave.set(k, d.id)
      }
    }
    const grupos = new Map<string, Deal[]>()
    for (const d of todos) { const r = raiz(d.id); grupos.set(r, [...(grupos.get(r) ?? []), d]) }

    const avanzado = (o: Deal) => !!(o.scheduled_date || o.scheduled_at || o.visited_at || o.appraisal_id || ['scheduled', 'not_visited', 'visited', 'appraisal_sent', 'followup', 'captured'].includes(o.stage))
    const absorbible = (o: Deal) => !avanzado(o) && (o.stage === 'request' || (o.stage === 'lost' && o._copia))
    const RANGO: Record<string, number> = { captured: 6, followup: 5, appraisal_sent: 4, visited: 3, not_visited: 2, scheduled: 1, lost: 0 }

    const plan: { queda: Deal; absorbidos: Deal[] }[] = []
    for (const g of grupos.values()) {
      if (g.length < 2) continue
      const candidatos = g.filter(absorbible)
      if (!candidatos.length) continue
      const avanzados = g.filter(avanzado).sort((a, b) => (RANGO[b.stage] ?? 0) - (RANGO[a.stage] ?? 0) || +b.created_at - +a.created_at)
      const usados = new Set<string>()
      for (const av of avanzados) {
        // Solo lo que entró ANTES de que se coordinara este proceso y es de la misma propiedad.
        const suyos = candidatos.filter((s) => !usados.has(s.id) && +s.created_at <= +av.created_at + 86_400_000 && compatibles(s, av))
        if (suyos.length) { suyos.forEach((s) => usados.add(s.id)); plan.push({ queda: av, absorbidos: suyos }) }
      }
      const resto = candidatos.filter((s) => !usados.has(s.id))
      const abiertas = resto.filter((s) => s.stage === 'request').sort((a, b) => +a.created_at - +b.created_at)
      if (abiertas.length) {
        const queda = abiertas[0]
        const absorbidos = resto.filter((s) => s.id !== queda.id && compatibles(s, queda))
        if (absorbidos.length) plan.push({ queda, absorbidos })
      }
    }

    const lote = crypto.randomUUID()
    let absorbidosTotal = 0
    const resumen: Record<string, number> = {}
    for (const { queda, absorbidos } of plan) {
      const primera = [queda, ...absorbidos].sort((a, b) => +a.created_at - +b.created_at)[0]
      const [antes] = await q(`SELECT to_jsonb(d) j FROM deals d WHERE id=$1`, [queda.id])
      const tipo = queda.stage === 'request' ? 'solicitudes repetidas' : `recorrido partido (queda en ${queda.stage})`
      resumen[tipo] = (resumen[tipo] ?? 0) + 1
      for (const a of absorbidos) {
        const [abs] = await q(`SELECT to_jsonb(d) j FROM deals d WHERE id=$1`, [a.id])
        const movidos: Record<string, string[]> = {}
        for (const [t, col] of MOVER) {
          const pk = t === 'video_bienvenida_enlaces' ? 'codigo' : 'id'
          const r = await q(`UPDATE ${t} SET ${col}=$1 WHERE ${col}=$2 RETURNING ${pk}::text k`, [queda.id, a.id])
          if (r.length) movidos[`${t}.${col}`] = r.map((x) => x.k)
        }
        const nota = (a.notes ?? '').trim()
        if (nota && !(queda.notes ?? '').includes(nota)) {
          const fecha = new Date(a.created_at).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })
          await q(`UPDATE deals SET notes = CASE WHEN coalesce(btrim(notes),'')='' THEN $2 ELSE notes || E'\\n\\n' || $2 END WHERE id=$1`, [queda.id, `De su solicitud del ${fecha}: ${nota}`])
          queda.notes = `${queda.notes ?? ''}${nota}`
        }
        await q(`INSERT INTO crm_fusion (lote, absorbido_id, queda_id, absorbido, queda_antes, movidos) VALUES ($1,$2,$3,$4,$5,$6)`,
          [lote, a.id, queda.id, abs.j, antes.j, JSON.stringify(movidos)])
        await q(`DELETE FROM crm_limpieza WHERE deal_id=$1`, [a.id])
        await q(`DELETE FROM crm_revision WHERE deal_id=$1`, [a.id])
        await q(`DELETE FROM mailchimp_sync_state WHERE deal_id=$1`, [a.id])
        await q(`DELETE FROM deals WHERE id=$1`, [a.id])
        absorbidosTotal++
      }
      // La primera entrada manda: cuándo entró y de dónde vino (si la primera lo sabe).
      await q(`UPDATE deals q SET created_at = p.created_at,
          origin = coalesce(p.origin, q.origin), landing_variant = coalesce(p.landing_variant, q.landing_variant),
          origin_metadata = coalesce(p.origin_metadata, q.origin_metadata),
          meta_campaign_id = coalesce(p.meta_campaign_id, q.meta_campaign_id), meta_campaign_name = coalesce(p.meta_campaign_name, q.meta_campaign_name),
          meta_adset_id = coalesce(p.meta_adset_id, q.meta_adset_id), meta_adset_name = coalesce(p.meta_adset_name, q.meta_adset_name),
          meta_ad_id = coalesce(p.meta_ad_id, q.meta_ad_id), meta_ad_name = coalesce(p.meta_ad_name, q.meta_ad_name),
          meta_placement = coalesce(p.meta_placement, q.meta_placement), meta_site_source = coalesce(p.meta_site_source, q.meta_site_source)
        FROM jsonb_populate_record(NULL::deals, $2::jsonb) p WHERE q.id=$1 AND p.created_at < q.created_at`,
        [queda.id, JSON.stringify(primera.id === queda.id ? antes.j : (await q(`SELECT absorbido j FROM crm_fusion WHERE absorbido_id=$1 AND lote=$2`, [primera.id, lote]))[0].j)])
    }

    // Verificaciones: nada se perdió.
    const huerfanos = await q(`SELECT count(*) n FROM crm_fusion f WHERE f.lote=$1 AND EXISTS (SELECT 1 FROM deals d WHERE d.id=f.absorbido_id)`, [lote])
    console.log({ recorridos_unidos: plan.length, procesos_absorbidos: absorbidosTotal, resumen, absorbidos_que_siguen_existiendo: Number(huerfanos[0].n) })
    const [m] = await q(`SELECT count(*) FILTER (WHERE origin='embudo') embudo_total,
        count(*) FILTER (WHERE origin='embudo' AND created_at >= '2026-01-01') embudo_2026,
        count(*) FILTER (WHERE origin='embudo' AND created_at >= '2026-01-01' AND (scheduled_at IS NOT NULL OR scheduled_date IS NOT NULL)) coordinadas_2026
      FROM deals`)
    console.log('después de unir:', m)
    if (APLICAR) { await c.query('COMMIT'); console.log('APLICADO · lote', lote) }
    else { await c.query('ROLLBACK'); console.log('simulación: nada se guardó (ROLLBACK)') }
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    await c.end()
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
