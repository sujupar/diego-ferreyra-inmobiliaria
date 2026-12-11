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
    // Mismo orden que lib/supabase/revision-comentarios.ts: actualizar si la versión es más nueva, si no insertar sin pisar.
    const guardar = async (texto: string, version: number) => {
      const u = await q(`UPDATE revision_comentarios SET texto=$2, version=$3, actualizado_en=now()
        WHERE revision='[TEST' AND item='general' AND autor=$1 AND version <= $3 RETURNING id`, [autor, texto, version])
      if (u.length === 0) await q(`INSERT INTO revision_comentarios (revision, item, autor, texto, version) VALUES ('[TEST', 'general', $1, $2, $3)
        ON CONFLICT (revision, item, autor) DO NOTHING`, [autor, texto, version])
    }
    await guardar('uno', 1)
    await guardar('dos', 2)
    const leer = () => q<{ texto: string }>(`SELECT texto FROM revision_comentarios WHERE revision='[TEST'`)
    let filas = await leer()
    ok(filas.length === 1 && filas[0].texto === 'dos', 'el autoguardado pisa el mismo comentario (UNIQUE)')
    await guardar('dos', 2)
    filas = await leer()
    ok(filas.length === 1 && filas[0].texto === 'dos', 'la misma versión mandada dos veces se acepta igual')
    await guardar('viejo que llegó tarde', 1)
    filas = await leer()
    ok(filas[0].texto === 'dos', 'un guardado con versión vieja no pisa uno nuevo')
    let tope = false
    try { await c.query('SAVEPOINT s'); await guardar('x'.repeat(10001), 3) } catch { tope = true; await c.query('ROLLBACK TO SAVEPOINT s') }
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
