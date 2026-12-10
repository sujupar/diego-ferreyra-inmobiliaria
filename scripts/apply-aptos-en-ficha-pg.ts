/**
 * Aplica `20261210000001_aptos_en_ficha.sql` en UNA transacción y la verifica:
 *  - las 3 columnas existen y nacen NULL en todas las filas,
 *  - ninguna propiedad se pierde,
 *  - el trigger guarda el status anterior al descartar y no lo pisa al descartar dos veces
 *    (probado en un SAVEPOINT sobre una propiedad [TEST, revertido).
 * Si algo no cuadra: ROLLBACK de todo.
 */
import { readFileSync } from 'node:fs'
import { Client } from 'pg'

async function main() {
  const c = new Client({ host: 'aws-0-us-west-2.pooler.supabase.com', port: 5432,
    user: 'postgres.mncsnastmcjdjxrehdep', password: process.env.SUPABASE_DB_PASSWORD,
    database: 'postgres', ssl: { rejectUnauthorized: false } })
  await c.connect()
  await c.query('BEGIN')
  try {
    const n0 = (await c.query('SELECT count(*)::int n FROM properties')).rows[0].n
    await c.query(readFileSync('supabase/migrations/20261210000001_aptos_en_ficha.sql', 'utf8'))
    const n1 = (await c.query('SELECT count(*)::int n FROM properties')).rows[0].n
    if (n0 !== n1) throw new Error(`cambió la cantidad de propiedades: ${n0} → ${n1}`)
    const cols = (await c.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='properties'
      AND column_name IN ('apto_credito','apto_profesional','status_antes_de_descartar')`)).rows.length
    if (cols !== 3) throw new Error(`faltan columnas (${cols}/3)`)
    const llenas = (await c.query(`SELECT count(*)::int n FROM properties WHERE apto_credito IS NOT NULL OR apto_profesional IS NOT NULL OR status_antes_de_descartar IS NOT NULL`)).rows[0].n
    if (llenas !== 0) throw new Error(`hay ${llenas} filas con valor: la migración no debía llenar nada`)

    const t = (await c.query(`SELECT id FROM properties WHERE title LIKE '[TEST%' AND status <> 'descartada' LIMIT 1`)).rows[0]
    if (t) {
      await c.query('SAVEPOINT prueba')
      const r1 = (await c.query(`UPDATE properties SET status='descartada' WHERE id=$1 RETURNING status_antes_de_descartar s`, [t.id])).rows[0].s
      const r2 = (await c.query(`UPDATE properties SET status='descartada' WHERE id=$1 RETURNING status_antes_de_descartar s`, [t.id])).rows[0].s
      await c.query('ROLLBACK TO SAVEPOINT prueba')
      console.log(`prueba del trigger: al descartar guardó "${r1}", al descartar otra vez sigue "${r2}"`)
      if (!r1 || r1 === 'descartada' || r1 !== r2) throw new Error('el trigger no guardó bien el status anterior')
    } else console.log('(sin propiedad [TEST no descartada: se saltea la prueba del trigger)')

    await c.query('COMMIT')
    console.log(`✅ aplicada — ${n1} propiedades, 3 columnas nuevas vacías, trigger activo`)
  } catch (e) {
    await c.query('ROLLBACK')
    throw e
  } finally { await c.end() }
}
main().catch(e => { console.error('Error (ROLLBACK):', e instanceof Error ? e.message : e); process.exit(1) })
