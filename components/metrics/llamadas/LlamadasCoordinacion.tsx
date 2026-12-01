'use client'

/**
 * Métricas de la coordinación (crm-llamadas-coordinacion, D4): SOLO la sección "Llamadas a las
 * solicitudes", con el selector de período del Tablero (sin "Comparar con": la sección no
 * compara). Lee `/api/metrics/llamadas`, que devuelve la misma sección que el Tablero.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { SeccionLlamadas as DatosSeccion } from '@/lib/metrics/tablero/llamadas'
import { hoyArgentina, rangoDeAtajo, type Atajo, type Rango } from '@/lib/metrics/panel/rango'
import { ATAJOS } from '@/components/metrics/tablero/atajos'
import { SeccionLlamadas } from '@/components/metrics/tablero/SeccionLlamadas'

interface Filtros { atajo: Atajo | 'personalizado'; rango: Rango }
const sel = 'rounded-md border px-2 py-1.5 text-sm bg-background'

export function LlamadasCoordinacion() {
  const [f, setF] = useState<Filtros>(() => ({ atajo: 'este_mes', rango: rangoDeAtajo('este_mes', hoyArgentina()) }))
  const [s, setS] = useState<DatosSeccion | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  /** Una respuesta de un pedido anterior (más lento) se descarta. */
  const pedido = useRef(0)

  const cargar = useCallback(async (r: Rango) => {
    const n = ++pedido.current
    setCargando(true); setError(null)
    try {
      const res = await fetch(`/api/metrics/llamadas?${new URLSearchParams({ desde: r.desde, hasta: r.hasta })}`)
      const d = await res.json().catch(() => null)
      if (n !== pedido.current) return
      if (!res.ok || !d?.llamadas) throw new Error(d?.error ?? `No se pudieron cargar las llamadas (error ${res.status}). Probá de nuevo.`)
      setS(d.llamadas)
    } catch (e) {
      if (n === pedido.current) setError(e instanceof Error ? e.message : 'No se pudieron cargar las llamadas.')
    } finally { if (n === pedido.current) setCargando(false) }
  }, [])

  useEffect(() => { cargar(f.rango) }, [f.rango.desde, f.rango.hasta, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const recargar = () => setVersion(v => v + 1)

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Métricas</h1>
        <p className="text-sm text-muted-foreground">Cómo vienen las llamadas a las solicitudes de tasación.</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="text-sm flex items-center gap-1.5">
          <span className="whitespace-nowrap text-muted-foreground">Período</span>
          <select className={sel} value={f.atajo} onChange={e => {
            const atajo = e.target.value as Filtros['atajo']
            setF(atajo === 'personalizado' ? { ...f, atajo } : { atajo, rango: rangoDeAtajo(atajo, hoyArgentina()) })
          }}>
            {ATAJOS.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
          </select>
        </label>
        {f.atajo === 'personalizado' && (
          <span className="flex items-center gap-1.5 text-sm">
            <input type="date" aria-label="Desde" className={sel} value={f.rango.desde} max={f.rango.hasta} onChange={e => e.target.value && setF({ ...f, rango: { ...f.rango, desde: e.target.value } })} />
            <span className="text-muted-foreground">a</span>
            <input type="date" aria-label="Hasta" className={sel} value={f.rango.hasta} min={f.rango.desde} onChange={e => e.target.value && setF({ ...f, rango: { ...f.rango, hasta: e.target.value } })} />
          </span>
        )}
        {cargando && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Cargando" />}
      </div>
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4" />{error}
          <Button size="sm" variant="outline" onClick={recargar}><RefreshCw className="h-4 w-4 mr-1" />Reintentar</Button>
        </div>
      ) : s ? (
        <SeccionLlamadas s={s} onReintentar={recargar} />
      ) : null}
    </div>
  )
}
