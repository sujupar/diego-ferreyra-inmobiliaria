'use client'

import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { creciendo, textoCuentas } from '@/lib/radar-olas/vista'
import type { OlaVista } from '@/lib/radar-olas/tipos'
import { MultBadge, fechaCorta } from './grilla'

const esHttp = (url: string) => /^https?:\/\//i.test(url)
const etiquetaTipo = (t: OlaVista['tipo']) => (t === 'tema' ? 'Tema' : 'Formato')

function Bloque({ titulo, texto }: { titulo: string; texto: string }) {
  if (!texto) return null
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">{titulo}</p>
      <p className="text-sm leading-relaxed whitespace-pre-wrap">{texto}</p>
    </div>
  )
}

function TarjetaOla({ o, onOpen }: { o: OlaVista; onOpen: () => void }) {
  const miniaturas = o.ejemplos.filter((e) => e.portada_url).slice(0, 3)
  return (
    <li className="shrink-0 w-64">
      <button
        type="button" onClick={onOpen}
        className="w-full h-full text-left rounded-xl border bg-card p-3 space-y-2 hover:shadow-md transition-shadow focus-visible:ring-2 focus-visible:ring-ring outline-none"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{etiquetaTipo(o.tipo)}</Badge>
          {creciendo(o) && <Badge>creciendo</Badge>}
        </div>
        <p className="text-sm font-medium leading-snug line-clamp-2">{o.titulo}</p>
        <p className="text-xs text-muted-foreground">{textoCuentas(o)}</p>
        {miniaturas.length > 0 && (
          <div className="flex gap-1.5">
            {miniaturas.map((e) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={e.shortcode} src={e.portada_url!} alt="" loading="lazy" className="h-20 w-14 rounded-md object-cover" />
            ))}
          </div>
        )}
      </button>
    </li>
  )
}

function DetalleOla({
  ola, onClose, onOculta,
}: { ola: OlaVista | null; onClose: () => void; onOculta: (id: string) => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Al abrir otra ola, el error de la anterior no se arrastra.
  useEffect(() => { setError(null); setOcupado(false) }, [ola?.id])

  async function ocultar() {
    if (!ola) return
    if (!window.confirm('¿Ocultar esta ola? No vuelve a aparecer.')) return
    setOcupado(true)
    setError(null)
    try {
      const res = await fetch(`/api/radar-olas/${ola.id}/ocultar`, { method: 'POST' })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || d.error) throw new Error(d.error || 'No se pudo ocultar la ola')
      onOculta(ola.id)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo ocultar la ola')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog open={!!ola} onOpenChange={(abierto) => { if (!abierto) onClose() }}>
      <DialogContent className="sm:max-w-3xl max-h-[90dvh] overflow-y-auto">
        {ola && (
          <>
            <DialogHeader>
              <DialogTitle>{ola.titulo}</DialogTitle>
              <DialogDescription>
                {etiquetaTipo(ola.tipo)} · {textoCuentas(ola)}{creciendo(ola) ? ' · creciendo' : ''}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 min-w-0">
              <Bloque titulo="De qué se trata" texto={ola.resumen} />
              <Bloque titulo="Qué pregunta la gente" texto={ola.preguntas_gente} />
              <Bloque titulo="Cómo la tomaría Diego" texto={ola.adaptacion_diego} />

              {ola.ejemplos.length > 0 && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">Ejemplos</p>
                  <ul className="flex gap-3 overflow-x-auto pb-1">
                    {ola.ejemplos.map((e) => (
                      <li key={e.shortcode} className="shrink-0 w-40 space-y-1">
                        {e.video_url ? (
                          <video
                            controls preload="none" playsInline poster={e.portada_url ?? undefined}
                            src={e.video_url} className="w-40 aspect-[9/16] rounded-lg bg-black object-cover"
                          />
                        ) : e.portada_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={e.portada_url} alt="" loading="lazy" className="w-40 aspect-[9/16] rounded-lg object-cover" />
                        ) : (
                          <div className="w-40 aspect-[9/16] rounded-lg bg-muted" aria-hidden />
                        )}
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="truncate">{e.cuenta}</span>
                          <MultBadge m={e.multiplicador} />
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {ola.reels.length > 0 && (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">Todos los videos de la ola</p>
                  <ul className="divide-y rounded-lg border">
                    {ola.reels.map((r) => (
                      <li key={r.shortcode} className="flex items-center gap-2 px-3 py-2 text-sm">
                        <span className="font-medium truncate">{r.cuenta}</span>
                        <MultBadge m={r.multiplicador} />
                        <span className="text-xs text-muted-foreground">{fechaCorta(r.publicado_at)}</span>
                        {esHttp(r.url) && (
                          <a
                            href={r.url} target="_blank" rel="noopener noreferrer"
                            className="ml-auto inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            Instagram <ExternalLink className="size-3.5" aria-hidden />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
              <div className="flex justify-end">
                <Button type="button" variant="outline" onClick={ocultar} disabled={ocupado}>
                  {ocupado ? 'Ocultando…' : 'Ocultar'}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

export default function Olas() {
  const [olas, setOlas] = useState<OlaVista[]>([])
  const [selId, setSelId] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const r = await fetch('/api/radar-olas')
        const d = await r.json()
        if (vivo && r.ok && Array.isArray(d.olas)) setOlas(d.olas as OlaVista[])
      } catch {
        // Sin olas no se muestra nada: la franja es un extra, no un error.
      }
    })()
    return () => { vivo = false }
  }, [])

  if (olas.length === 0) return null
  const sel = olas.find((o) => o.id === selId) ?? null

  return (
    <section aria-labelledby="olas-titulo" className="space-y-2">
      <h2 id="olas-titulo" className="text-sm font-semibold">Olas</h2>
      <ul className="flex gap-3 overflow-x-auto pb-2">
        {olas.map((o) => <TarjetaOla key={o.id} o={o} onOpen={() => setSelId(o.id)} />)}
      </ul>
      <DetalleOla
        ola={sel}
        onClose={() => setSelId(null)}
        onOculta={(id) => setOlas((prev) => prev.filter((o) => o.id !== id))}
      />
    </section>
  )
}
