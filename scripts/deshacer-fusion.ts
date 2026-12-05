/**
 * Deshace un lote de `fusionar-recorridos.ts`: vuelve a crear los procesos absorbidos, les devuelve sus tareas,
 * actividades, historial y envíos, y deja el proceso que quedó como estaba antes.
 *   node --env-file=.env.local --import tsx scripts/deshacer-fusion.ts <lote>            # simula (ROLLBACK)
 *   node --env-file=.env.local --import tsx scripts/deshacer-fusion.ts <lote> --aplicar
 *
 * Lo que NO vuelve (revisión del PR #133): las filas de `crm_limpieza`, `crm_revision` y
 * `mailchimp_sync_state` del absorbido, que la fusión borra sin guardar (describían al duplicado
 * mismo). Y las notas del que quedó NO se pisan: el texto "De su solicitud del…" que sumó la
 * fusión queda, para no borrar lo que el equipo escribió después.
 */
import { Client } from 'pg'

const lote = process.argv[2]
const APLICAR = process.argv.includes('--aplicar')
const PK: Record<string, string> = { video_bienvenida_enlaces: 'codigo' }
const CAMPOS_QUEDA = ['created_at', 'origin', 'landing_variant', 'origin_metadata', 'meta_campaign_id', 'meta_campaign_name',
  'meta_adset_id', 'meta_adset_name', 'meta_ad_id', 'meta_ad_name', 'meta_placement', 'meta_site_source']

async function main() {
  if (!/^[0-9a-f-]{36}$/i.test(lote ?? '')) throw new Error('Falta el lote')
  const c = new Client({
    host: 'aws-0-us-west-2.pooler.supabase.com', port: 5432, user: 'postgres.mncsnastmcjdjxrehdep',
    password: process.env.SUPABASE_DB_PASSWORD, database: 'postgres', ssl: { rejectUnauthorized: false },
  })
  await c.connect()
  try {
    await c.query('BEGIN')
    const filas = (await c.query(`SELECT * FROM crm_fusion WHERE lote=$1 AND deshecho_en IS NULL ORDER BY creado_en DESC`, [lote])).rows
    const restaurados = new Set<string>()
    for (const f of filas) {
      await c.query(`INSERT INTO deals SELECT * FROM jsonb_populate_record(NULL::deals, $1::jsonb)`, [f.absorbido])
      // El disparador de etapas anota un "alta" nueva al reinsertar; su historial real vuelve abajo.
      await c.query(`DELETE FROM deal_stage_history WHERE deal_id=$1 AND from_stage IS NULL AND changed_at=now()`, [f.absorbido_id])
      for (const [clave, ids] of Object.entries(f.movidos as Record<string, string[]>)) {
        const [t, col] = clave.split('.')
        await c.query(`UPDATE ${t} SET ${col}=$1 WHERE ${PK[t] ?? 'id'}::text = ANY($2)`, [f.absorbido_id, ids])
      }
      // El que quedó vuelve a como estaba antes del PRIMER absorbido de este lote.
      if (!restaurados.has(f.queda_id)) {
        const primera = (await c.query(`SELECT queda_antes FROM crm_fusion WHERE lote=$1 AND queda_id=$2 ORDER BY creado_en ASC LIMIT 1`, [lote, f.queda_id])).rows[0].queda_antes
        await c.query(`UPDATE deals q SET ${CAMPOS_QUEDA.map((k) => `${k}=p.${k}`).join(', ')}
          FROM jsonb_populate_record(NULL::deals, $2::jsonb) p WHERE q.id=$1`, [f.queda_id, primera])
        restaurados.add(f.queda_id)
      }
      await c.query(`UPDATE crm_fusion SET deshecho_en=now() WHERE id=$1`, [f.id])
    }
    console.log({ procesos_restaurados: filas.length, procesos_que_quedaban: restaurados.size })
    if (APLICAR) { await c.query('COMMIT'); console.log('DESHECHO') }
    else { await c.query('ROLLBACK'); console.log('simulación: nada se guardó (ROLLBACK)') }
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    await c.end()
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
