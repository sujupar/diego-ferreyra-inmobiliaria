import { NextResponse } from 'next/server'
import { runPublishWorker } from '@/lib/portals/worker'
import { alcanceDelTick } from '@/lib/portals/worker-decisiones'

export const maxDuration = 60

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET
  return !!secret && req.headers.get('x-cron-secret') === secret
}

/**
 * Lo llama pg_cron cada minuto contra inmodf.com.ar → worker completo.
 * Desde cualquier otro host (las vistas previas usan la base de PRODUCCIÓN)
 * solo procesa las propiedades de `?solo=<uuid,uuid>`; sin eso, no hace nada.
 * Así una prueba en la vista previa nunca toca avisos reales.
 */
export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: 'unauthorized' }, { status: 403 })
  const url = new URL(req.url)
  const host = req.headers.get('x-forwarded-host') ?? url.host
  const alcance = alcanceDelTick(host, url.searchParams.get('solo'))
  try {
    const r = await runPublishWorker(alcance)
    return NextResponse.json({ ok: true, ...r, ...(alcance.modo === 'nada' ? { motivo: alcance.motivo } : {}) })
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Error' }, { status: 500 })
  }
}

export async function GET(req: Request) {
  return POST(req)
}
