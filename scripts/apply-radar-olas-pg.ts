/**
 * Aplica la migración de olas del radar y VERIFICA el resultado.
 * Aborta (exit 1) si algo no cuadra. NO se corre al escribirla: se aplica en el despliegue.
 *
 * Correr: node --env-file=.env.local --import tsx scripts/apply-radar-olas-pg.ts
 */
import { readFileSync } from 'node:fs'
import { Client } from 'pg'

const MIGRACION = 'supabase/migrations/20261201000001_radar_olas.sql'
const TABLAS = ['radar_clasificados', 'radar_olas']

function exigir(cond: boolean, msg: string) {
  if (!cond) throw new Error(msg)
}

async function main() {
  if (!process.env.SUPABASE_DB_PASSWORD) throw new Error('falta SUPABASE_DB_PASSWORD (está en .env.local)')
  const c = new Client({
    host: 'aws-0-us-west-2.pooler.supabase.com', port: 5432,
    user: 'postgres.mncsnastmcjdjxrehdep', password: process.env.SUPABASE_DB_PASSWORD,
    database: 'postgres', ssl: { rejectUnauthorized: false },
  })
  await c.connect()
  try {
    // Las olas existentes antes de aplicar: re-correr la migración no debe tocarlas.
    const { rows: [previa] } = await c.query(
      `SELECT to_regclass('public.radar_olas') IS NOT NULL AS existe`)
    let olasAntes = 0
    if (previa.existe) {
      const { rows: [r] } = await c.query(`SELECT count(*)::int AS n FROM public.radar_olas`)
      olasAntes = r.n
    }

    await c.query(readFileSync(MIGRACION, 'utf8'))

    const { rows: tablas } = await c.query<{ tablename: string; rowsecurity: boolean }>(
      `SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' AND tablename = ANY($1)`, [TABLAS])
    exigir(tablas.length === TABLAS.length, `no existen las ${TABLAS.length} tablas ${TABLAS.join(', ')}`)
    exigir(tablas.every(t => t.rowsecurity), 'alguna tabla sin RLS')

    const { rows: [col] } = await c.query(
      `SELECT count(*)::int AS n FROM information_schema.columns
       WHERE table_schema='public' AND table_name='radar_olas' AND column_name='ejemplos_limpios_at'`)
    exigir(col.n === 1, 'falta la columna radar_olas.ejemplos_limpios_at')

    const { rows: cfg } = await c.query<{ clave: string; valor: unknown }>(
      `SELECT clave, valor FROM public.radar_config WHERE clave IN ('olas_dias','olas_min_cuentas')`)
    const v = (k: string) => Number(cfg.find(f => f.clave === k)?.valor)
    exigir(v('olas_dias') === 7, `olas_dias=${v('olas_dias')}, esperaba 7`)
    exigir(v('olas_min_cuentas') === 3, `olas_min_cuentas=${v('olas_min_cuentas')}, esperaba 3`)

    const { rows: [esperados] } = await c.query(
      `SELECT count(*)::int AS n FROM public.video_refs
       WHERE fuente='radar' AND ig_shortcode IS NOT NULL AND categoria IS NOT NULL AND cuenta IS NOT NULL`)
    const { rows: [clas] } = await c.query(`SELECT count(*)::int AS n FROM public.radar_clasificados`)
    exigir(clas.n >= esperados.n, `radar_clasificados=${clas.n} < reels del radar publicados=${esperados.n}`)

    const { rows: [olas] } = await c.query(`SELECT count(*)::int AS n FROM public.radar_olas`)
    exigir(olas.n === olasAntes, `radar_olas cambió: ${olasAntes} -> ${olas.n}`)

    console.log(`tablas+RLS OK (${TABLAS.length}) · olas_dias=7 · olas_min_cuentas=3 · ejemplos_limpios_at OK`)
    console.log(`radar_clasificados=${clas.n} (reels del radar publicados=${esperados.n}) · radar_olas=${olas.n}`)
  } finally {
    await c.end()
  }
  console.log('\nOK')
}

main().catch(e => { console.error('ERROR:', e instanceof Error ? e.message : e); process.exit(1) })
