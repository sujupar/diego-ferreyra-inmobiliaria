'use client'
import { useEffect, useMemo, useState, useCallback } from 'react'
import { Loader2, ExternalLink, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AttrField, type CampoAtributo } from './AttrField'
import { aplicarCambios, diferencias, type Valores } from '@/lib/portals/edicion-comun'
import { resumenDeCambios, mensajeDeErrorDeRed } from './editar-aviso-estado'

type Portal = 'mercadolibre' | 'argenprop'
interface Aviso {
  titulo: string; descripcion: string; descripcionFicha: string | null; tituloMax: number
  valores: Valores; sugeridos: Valores; required: CampoAtributo[]; recommended: CampoAtributo[]
  externalUrl: string | null; permiteVaciar: boolean; otroPortal: string | null
  /** Ids que maneja la ficha: se muestran, pero se cambian en "Modificar ficha". */
  deFicha?: string[]
}
const NOMBRE: Record<Portal, string> = { mercadolibre: 'MercadoLibre', argenprop: 'Argenprop' }
const RUTA: Record<Portal, string> = { mercadolibre: 'ml-aviso', argenprop: 'ap-aviso' }

/** Lee el body sin romperse si el servidor devolvió una página de error HTML (504 de Netlify). */
async function leerJson(r: Response): Promise<Record<string, unknown>> {
  const t = await r.text()
  try { return JSON.parse(t) } catch { return { error: r.status === 504 ? 'El portal tardó demasiado. Probá de nuevo.' : `Error ${r.status}` } }
}

/** Valor legible de un dato del aviso (los de la ficha se muestran, no se editan). */
const legible = (v: { value_name?: string; value_id?: string } | null | undefined) => v?.value_name || v?.value_id || '—'

export function EditarAvisoPanel({ propertyId, portal, onCerrar }: { propertyId: string; portal: Portal; onCerrar: () => void }) {
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [valores, setValores] = useState<Valores>({})
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState<{ expensasEnFicha: boolean } | null>(null)

  const cargar = useCallback(async () => {
    setError(null); setAviso(null); setListo(null)
    const r = await fetch(`/api/properties/${propertyId}/${RUTA[portal]}`)
    const j = await leerJson(r)
    if (!r.ok) { setError(String(j.error ?? 'No se pudo traer el aviso.')); return }
    const a = j as unknown as Aviso
    setAviso(a)
    // Lo sugerido arranca completado y cuenta como cambio — salvo los datos de la
    // ficha, que los actualiza la plataforma sola en los dos portales.
    const deFicha = new Set(a.deFicha ?? [])
    const sugeridos = Object.fromEntries(Object.entries(a.sugeridos).filter(([id]) => !deFicha.has(id)))
    setValores(aplicarCambios(a.valores, sugeridos))
  }, [propertyId, portal])
  useEffect(() => { void cargar() }, [cargar])

  const cambiosValores = useMemo(() => (aviso ? diferencias(aviso.valores, valores) : {}), [aviso, valores])
  const total = Object.keys(cambiosValores).length
  const deFicha = useMemo(() => new Set(aviso?.deFicha ?? []), [aviso])
  const todos = aviso ? [...aviso.required, ...aviso.recommended] : []
  const campos = todos.filter(a => !deFicha.has(a.id))
  const camposDeFicha = todos.filter(a => deFicha.has(a.id))
  const enlaceFicha = `/properties/${propertyId}?tab=propiedad`

  async function guardar() {
    if (!aviso) return
    setEnviando(true); setError(null)
    try {
      let r: Response
      try {
        r = await fetch(`/api/properties/${propertyId}/${RUTA[portal]}`, {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ cambios: { valores: cambiosValores } }),
        })
      } catch (e) {
        // El fetch mismo tiró (sin conexión) — no hay Response que leer con
        // leerJson(). Se muestra el aviso y se sigue en confirmando=true con
        // lo que la persona tipeó intacto, para que pueda reintentar.
        setError(mensajeDeErrorDeRed(e)); return
      }
      const j = await leerJson(r)
      if (!r.ok) { setError(String(j.error ?? 'El portal rechazó el cambio.')); setConfirmando(false); return }
      setListo({ expensasEnFicha: j.expensasEnFicha === true })
    } finally { setEnviando(false) }
  }

  if (error && !aviso) return (
    <div className="space-y-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800">
      <p>{error}</p>
      <div className="flex gap-2"><Button size="sm" onClick={() => void cargar()}>Reintentar</Button><Button size="sm" variant="ghost" onClick={onCerrar}>Volver</Button></div>
    </div>
  )
  if (!aviso) return <p className="flex items-center gap-2 py-10 justify-center text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Trayendo el aviso de {NOMBRE[portal]}…</p>
  if (listo) return (
    <div className="space-y-3 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm">
      <p className="font-medium text-emerald-800">Listo, el aviso se actualizó.</p>
      {listo.expensasEnFicha && aviso.otroPortal && <p>También quedaron en la ficha y se van a mandar a {aviso.otroPortal} en unos minutos.</p>}
      {aviso.externalUrl && <a href={aviso.externalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline text-[color:var(--brand)]">Ver en {NOMBRE[portal]}<ExternalLink className="h-3 w-3" /></a>}
      <div><Button size="sm" variant="ghost" onClick={onCerrar}>Volver</Button></div>
    </div>
  )

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={onCerrar}><ArrowLeft className="h-4 w-4 mr-1" />Volver</Button>
      <section className="space-y-2 rounded-lg border bg-muted/40 p-3">
        <p className="text-xs font-semibold uppercase text-muted-foreground">Datos de la ficha (como están hoy en {NOMBRE[portal]})</p>
        <p className="text-sm">
          El título, la descripción, las características y los aptos se editan en{' '}
          <a href={enlaceFicha} className="underline text-[color:var(--brand)]">Modificar ficha</a>{' '}
          y se actualizan solos en los dos portales.
        </p>
        <dl className="space-y-2 text-sm">
          <div><dt className="text-xs text-muted-foreground">Título</dt><dd className="break-words">{aviso.titulo || '—'}</dd></div>
          <div>
            <dt className="text-xs text-muted-foreground">Descripción</dt>
            <dd className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded border bg-background p-2 text-xs">{aviso.descripcion || '—'}</dd>
          </div>
          {camposDeFicha.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {camposDeFicha.map(a => (
                <div key={a.id}><dt className="text-xs text-muted-foreground">{a.name}</dt><dd>{legible(aviso.valores[a.id])}</dd></div>
              ))}
            </div>
          )}
        </dl>
      </section>
      <section className="space-y-2">
        <p className="text-xs font-semibold uppercase text-muted-foreground">Datos del aviso</p>
        <div className="grid sm:grid-cols-2 gap-3">
          {campos.map(a => {
            const sugerido = !!aviso.sugeridos[a.id] && !!cambiosValores[a.id]
            const tieneEnPortal = !!aviso.valores[a.id]
            return (
              <label key={a.id} className="space-y-1">
                <span className="text-sm">{a.name}{sugerido && <span className="ml-2 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium text-blue-800">Se va a agregar</span>}</span>
                <AttrField attr={a} value={valores[a.id]} onSet={v => {
                  if (!v && tieneEnPortal && !aviso.permiteVaciar) return // ML SÍ deja vaciar (sonda 2026-09-30); guard para portales que no
                  setValores(prev => { const n = { ...prev }; if (v) n[a.id] = v; else delete n[a.id]; return n })
                }} />
              </label>
            )
          })}
        </div>
      </section>
      {error && <p className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {confirmando ? (
        <div className="space-y-3 rounded-lg border p-4 text-sm">
          <p className="font-medium">Vas a cambiar en {NOMBRE[portal]}:</p>
          <ul className="list-disc pl-5 space-y-0.5">
            {resumenDeCambios(cambiosValores, campos, aviso.valores).map(l => <li key={l}>{l}</li>)}
          </ul>
          <div className="flex gap-2">
            <Button onClick={() => void guardar()} disabled={enviando}>{enviando ? <><Loader2 className="h-4 w-4 animate-spin mr-1" />Enviando…</> : 'Confirmar y enviar'}</Button>
            <Button variant="ghost" onClick={() => setConfirmando(false)} disabled={enviando}>Volver a editar</Button>
          </div>
        </div>
      ) : (
        <div className="max-md:sticky max-md:bottom-0 max-md:-mx-4 max-md:border-t max-md:bg-background max-md:px-4 max-md:pt-3 max-md:pb-safe">
          <Button className="w-full" disabled={total === 0} onClick={() => setConfirmando(true)}>Guardar cambios ({total})</Button>
        </div>
      )}
    </div>
  )
}
