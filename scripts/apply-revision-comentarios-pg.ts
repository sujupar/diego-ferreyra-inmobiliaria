/**
 * Prueba `20261211000001_revision_comentarios.sql` dos veces dentro de una transacción con ROLLBACK
 * (base de producción) y, con `--aplicar`, la aplica y verifica.
 *   node --env-file=.env.local --import tsx scripts/apply-revision-comentarios-pg.ts [--aplicar]
 */
import { readFileSync } from 'node:fs'
import { Client } from 'pg'

const SQL = readFileSync('supabase/migrations/20261211000001_revision_comentarios.sql', 'utf8')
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
  const q = async <R = Record<string, unknown>>(s: string, v?: unknown[]) => (await c.query(s, v)).rows as R[]
  const verificar = async () => {
    const [t] = await q<{ rls: boolean }>(`SELECT relrowsecurity rls FROM pg_class WHERE oid='public.revision_comentarios'::regclass`)
    ok(t?.rls, 'revision_comentarios existe con RLS')
    const g = await q(`SELECT grantee, privilege_type FROM information_schema.role_table_grants WHERE table_name='revision_comentarios' AND grantee IN ('anon','authenticated')`)
    ok(g.length === 0, 'anon y authenticated sin permisos')
  }
  try {
    await c.query('BEGIN')
    await c.query("SET LOCAL lock_timeout='5s'")
    await c.query(SQL)
    await c.query(SQL)
    await verificar()
    const [{ id: autor }] = await q<{ id: string }>(`SELECT id FROM profiles LIMIT 1`)
    const upsert = `INSERT INTO revision_comentarios (revision, item, autor, texto) VALUES ('[TEST', 'general', $1, $2)
      ON CONFLICT (revision, item, autor) DO UPDATE SET texto = excluded.texto, actualizado_en = now()`
    await q(upsert, [autor, 'uno'])
    await q(upsert, [autor, 'dos'])
    const filas = await q<{ texto: string }>(`SELECT texto FROM revision_comentarios WHERE revision='[TEST'`)
    ok(filas.length === 1 && filas[0].texto === 'dos', 'el autoguardado pisa el mismo comentario (UNIQUE)')
    let tope = false
    try { await c.query('SAVEPOINT s'); await q(upsert, [autor, 'x'.repeat(10001)]) } catch { tope = true; await c.query('ROLLBACK TO SAVEPOINT s') }
    ok(tope, 'el comentario tiene tope de 10000')
    await c.query('ROLLBACK')
    console.log('Prueba con ROLLBACK: OK')
    if (process.argv.includes('--aplicar')) {
      await c.query(SQL)
      await verificar()
      console.log('APLICADA')
    }
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    await c.end()
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
