/**
 * Prueba `20261203000001_crm_limpieza.sql` entera dentro de una transacción con ROLLBACK (base
 * de producción) y, con `--aplicar`, la aplica.
 *   node --env-file=.env.local --import tsx scripts/apply-crm-limpieza-pg.ts [--aplicar]
 */
import { readFileSync } from 'node:fs'
import { Client } from 'pg'

const SQL = readFileSync('supabase/migrations/20261203000001_crm_limpieza.sql', 'utf8')
const N = '[TEST] apply-limpieza'
function ok(x: unknown, m: string): void {
  if (!x) throw new Error(`¡ALERTA! ${m}`)
  console.log(`✓ ${m}`)
}

async function main(): Promise<void> {
  const c = new Client({
    host: 'aws-0-us-west-2.pooler.supabase.com', port: 5432, user: 'postgres.mncsnastmcjdjxrehdep',
    password: process.env.SUPABASE_DB_PASSWORD, database: 'postgres', ssl: { rejectUnauthorized: false },
  })
  await c.connect()
  const q = async <R = Record<string, never>>(s: string, v?: unknown[]) => (await c.query(s, v)).rows as R[]
  try {
    await c.query('BEGIN')
    await c.query("SET LOCAL lock_timeout='5s'")
    await c.query(SQL)
    await c.query(SQL)
    const [{ id: autor }] = await q<{ id: string }>(`SELECT id FROM profiles WHERE is_active LIMIT 1`)
    const [{ id: ct }] = await q<{ id: string }>(`INSERT INTO contacts (full_name) VALUES ($1) RETURNING id`, [N])
    const crear = async (stage: string, dia: string | null, notes: string | null, ad: string | null) =>
      (await q<{ id: string }>(`INSERT INTO deals (contact_id, property_address, stage, scheduled_date, notes, meta_ad_id, stage_changed_at)
        VALUES ($1,$2,$3,$4::date,$5,$6,now()-interval '90 days') RETURNING id`, [ct, N, stage, dia, notes, ad]))[0].id
    const ver = async (id: string) => (await q<{ d: Record<string, unknown> }>(`SELECT to_jsonb(d) - 'updated_at' - 'stage_changed_by' d FROM deals d WHERE id=$1`, [id]))[0].d
    const item = async (id: string, destino?: string) => {
      const d = await ver(id)
      return { id, etapa: d.stage, cambio: d.stage_changed_at, dia: d.scheduled_date, destino: destino ?? null, destino_etapa: destino ? (await ver(destino)).stage : null }
    }
    const copia = await crear('request', null, 'Mensaje original', 'ad-1')
    const copia2 = await crear('request', null, 'Segundo mensaje', null)
    const destino = await crear('scheduled', '2026-12-01', null, null)
    const viejo = await crear('followup', null, null, null)
    const tarea = async (deal: string, tipo: string, canal: string) =>
      (await q<{ id: string }>(`INSERT INTO tasks (type,title,assigned_to,deal_id,channel,status) VALUES ($1,$2,$3,$4,$5,'pending') RETURNING id`, [tipo, N, autor, deal, canal]))[0].id
    const t1 = await tarea(copia, 'update_contact', 'call')
    const t2 = await tarea(viejo, 'follow_up', 'call')
    const est = async (id: string) => (await q<{ status: string }>(`SELECT status FROM tasks WHERE id=$1`, [id]))[0].status
    const antes = await Promise.all([copia, copia2, destino, viejo].map(ver))
    const aplicar = async (lote: string, accion: string, items: unknown[], o: { motivo?: string; asesor?: string; tarea?: boolean } = {}) =>
      (await q<{ n: number }>(`SELECT crm_limpieza_aplicar($1,$2,$3::jsonb,$4,$5,$6,$7) n`, [lote, accion, JSON.stringify(items), autor, o.motivo ?? null, o.asesor ?? null, o.tarea ?? false]))[0].n
    const deshacer = async (lote: string) => (await q<{ n: number }>(`SELECT crm_limpieza_deshacer($1,$2) n`, [lote, autor]))[0].n
    const L = (i: number) => `00000000-0000-4000-8000-00000000000${i}`

    ok((await aplicar(L(1), 'descartar', [{ ...(await item(viejo)), cambio: '2020-01-01' }], { motivo: 'x' })) === 0, 'cambió en el medio: se omite')
    ok((await aplicar(L(1), 'descartar', [await item(viejo)], { motivo: 'Importado' })) === 1, 'descartar')
    let d = await ver(viejo)
    ok(d.stage === 'lost' && d.lost_at === null, 'descartado sin lost_at (no cuenta como pérdida del mes)')
    ok((await est(t2)) === 'dismissed', 'su tarea queda cerrada')
    ok((await q(`SELECT 1 FROM contact_activities WHERE deal_id=$1 AND automatic AND body LIKE '%Importado%'`, [viejo])).length === 1, 'nota en la ficha')
    ok((await q(`SELECT 1 FROM deal_stage_history WHERE deal_id=$1 AND to_stage='lost' AND changed_by=$2`, [viejo, autor])).length === 1, 'historial con autor')
    ok((await aplicar(L(2), 'copia', [{ ...(await item(copia, destino)), destino_etapa: 'visited' }], { motivo: 'x' })) === 0, 'el destino cambió: se omite')
    ok((await aplicar(L(2), 'copia', [await item(copia, destino), await item(copia2, destino)], { motivo: 'Repetida' })) === 2, 'cerrar dos copias del mismo destino')
    d = await ver(destino)
    ok(String(d.notes).includes('Mensaje original') && String(d.notes).includes('Segundo mensaje') && d.meta_ad_id === 'ad-1', 'mensajes y campaña en el que queda')
    ok((await est(t1)) === 'dismissed', 'la tarea de la copia, cerrada')
    ok((await deshacer(L(2))) === 2 && (await deshacer(L(1))) === 1, 'deshacer las dos tandas')
    const despues = await Promise.all([copia, copia2, destino, viejo].map(ver))
    ok(JSON.stringify(antes) === JSON.stringify(despues), 'los cuatro procesos quedan idénticos a como estaban')
    ok((await est(t1)) === 'pending' && (await est(t2)) === 'pending', 'las tareas vuelven a pendientes')
    ok((await q(`SELECT 1 FROM contact_activities WHERE contact_id=$1`, [ct])).length === 0, 'sin notas sobrantes')
    ok((await deshacer(L(1))) === 0, 'deshacer dos veces no hace nada')
    ok((await aplicar(L(3), 'asignar', [await item(viejo)], { asesor: autor, tarea: true })) === 1, 'asignar')
    ok((await ver(viejo)).assigned_to === autor && (await q(`SELECT 1 FROM tasks WHERE deal_id=$1 AND title LIKE 'Retomar%' AND status='pending'`, [viejo])).length === 1, 'asesor y tarea')
    ok((await aplicar(L(4), 'asignar', [await item(viejo)], { asesor: autor })) === 0, 'con asesor no se pisa')
    await c.query('SAVEPOINT s')
    await c.query(`UPDATE deals SET stage='appraisal_sent', stage_changed_at=now() WHERE id=$1`, [viejo])
    ok((await deshacer(L(3))) === 0, 'trabajado después de asignar: deshacer no le saca el asesor')
    await c.query('ROLLBACK TO s')
    ok((await deshacer(L(3))) === 1 && (await ver(viejo)).assigned_to === null, 'deshacer la asignación')
    ok((await aplicar(L(5), 'revisado', [await item(viejo)])) === 1, 'revisado')
    await aplicar(L(6), 'descartar', [await item(viejo)], { motivo: 'x' })
    await c.query(`UPDATE deals SET stage='followup', stage_changed_at=now()+interval '1 second' WHERE id=$1`, [viejo])
    ok((await deshacer(L(6))) === 0, 'si alguien lo movió después, deshacer no lo toca')
    const [g] = await q<{ a: boolean; b: boolean; s: boolean }>(`SELECT has_function_privilege('authenticated','crm_limpieza_deshacer(uuid,uuid)','execute') a, has_table_privilege('authenticated','crm_limpieza','select') b, has_function_privilege('service_role','crm_limpieza_deshacer(uuid,uuid)','execute') s`)
    ok(!g.a && !g.b && g.s, 'solo service role')
    await c.query('ROLLBACK')
    console.log('· prueba revertida')
    if (process.argv.includes('--aplicar')) {
      await c.query(SQL)
      await c.query(`NOTIFY pgrst, 'reload schema'`)
      ok((await q(`SELECT 1 FROM pg_proc WHERE proname LIKE 'crm_limpieza_%'`)).length === 2, 'aplicada')
    }
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    await c.end()
  }
}
main().catch((e) => { console.error(e.message); process.exit(1) })
